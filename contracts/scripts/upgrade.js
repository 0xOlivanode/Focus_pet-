// Upgrades FocusPet and deploys the contracts that go with it.
//
//   Rehearse (sends nothing to the real network, needs no private key):
//     anvil --fork-url https://forno.celo.org        (in another terminal)
//     npx hardhat run scripts/upgrade.js --network fork
//
//   For real, with the owner's PRIVATE_KEY in .env:
//     CONFIRM=upgrade npx hardhat run scripts/upgrade.js --network celo
//
// If a run stops half way, run it again with the addresses it printed so they
// aren't deployed twice: RULES=0x.. IMPLEMENTATION=0x.. FORWARDER=0x.. PLEDGES=0x..
const hre = require("hardhat");
const { ethers, network } = hre;

const PROXY = "0x077AC6fAaE04B64b1CF8586F95D890491Bed04E7";
const IMPLEMENTATION_SLOT = "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc";

async function main() {
  const isFork = network.name === "fork";
  if (!isFork && network.name !== "celo") throw new Error("Use --network fork or --network celo");

  const { chainId } = await ethers.provider.getNetwork();
  if (chainId !== 42220n) throw new Error(`Expected Celo mainnet (42220), got chain ${chainId}`);

  const live = await ethers.getContractAt("FocusPet", PROXY);
  const owner = await live.owner();
  let signer;
  if (isFork) {
    await network.provider.send("anvil_impersonateAccount", [owner]); // fails on a real network
    await network.provider.send("anvil_setBalance", [owner, "0x56BC75E2D63100000"]);
    signer = await ethers.getSigner(owner);
  } else {
    [signer] = await ethers.getSigners();
    if (!signer) throw new Error("Set PRIVATE_KEY in .env");
    if (signer.address.toLowerCase() !== owner.toLowerCase()) {
      throw new Error(`Only the owner ${owner} can upgrade; .env has the key for ${signer.address}`);
    }
    if (process.env.CONFIRM !== "upgrade") throw new Error("This is the real network. Set CONFIRM=upgrade to go ahead.");
  }
  console.log(`Network: ${network.name}\nOwner:   ${owner}`);

  // A copy of what must not change.
  const read = async () => {
    const names = [
      "owner", "goodDollar", "ubiPool", "cfaForwarder", "treasury", "usdt", "discountBps", "discountEndTime",
    ];
    return JSON.stringify(await Promise.all(names.map(async (n) => [n, String(await live[n]())])));
  };
  const before = await read();
  const usersBefore = await live.totalUsers();
  const goodDollar = await live.goodDollar();

  const deploy = async (name, envName, args = [], libraries = {}) => {
    const known = process.env[envName];
    if (known) {
      if ((await ethers.provider.getCode(known)) === "0x") throw new Error(`${envName}: no contract at ${known}`);
      console.log(`${name}: using ${known}`);
      return known;
    }
    const c = await (await ethers.getContractFactory(name, { signer, libraries })).deploy(...args);
    await c.waitForDeployment();
    const address = await c.getAddress();
    console.log(`${name}: deployed at ${address} (${envName}=${address})`);
    return address;
  };
  const rules = await deploy("PetRules", "RULES");
  const implementation = await deploy("FocusPet", "IMPLEMENTATION", [], { PetRules: rules });
  const forwarder = await deploy("FocusForwarder", "FORWARDER", [goodDollar, PROXY]);

  const pet = live.connect(signer);
  const current = ethers.getAddress("0x" + (await ethers.provider.getStorage(PROXY, IMPLEMENTATION_SLOT)).slice(26));
  if (current.toLowerCase() !== implementation.toLowerCase()) {
    console.log(`Upgrading from ${current}`);
    console.log("  (keep that address: upgrading back to it undoes this upgrade)");
    await (await pet.upgradeToAndCall(implementation, "0x")).wait();
  }
  if ((await read()) !== before) throw new Error("Settings changed during the upgrade. Investigate before going on.");
  // Players may join or leave while this runs, so only a big change is a problem.
  const users = await live.totalUsers();
  if (users + 50n < usersBefore) throw new Error(`User count fell from ${usersBefore} to ${users}`);

  const pledges = await deploy("FocusPledges", "PLEDGES", [goodDollar, PROXY, await live.ubiPool(), forwarder]);
  if ((await live.pledges()).toLowerCase() !== pledges.toLowerCase()) await (await pet.setPledges(pledges)).wait();
  if (!(await live.isTrustedForwarder(forwarder))) await (await pet.setTrustedForwarder(forwarder)).wait();

  const food = await live.getItem("FOOD");
  console.log(`Users: ${users}. Food: ${ethers.formatEther(food.gPrice)} G$ / $${ethers.formatUnits(food.usdtPrice, 6)}`);
  console.log("Next: scripts/add-items.js puts the new items in the shop.");
  console.log("Done. Pledges and gasless requests are on.");
  console.log(`Set NEXT_PUBLIC_FORWARDER_ADDRESS=${forwarder} in the app to use it.`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
