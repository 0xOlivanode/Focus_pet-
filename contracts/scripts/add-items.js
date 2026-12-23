// Puts the items in items.json into the shop, or brings them up to date. Run it
// after upgrade.js. It only sends what differs, so it is safe to run again.
//
//   Rehearse:  npx hardhat run scripts/add-items.js --network fork
//   For real:  CONFIRM=items npx hardhat run scripts/add-items.js --network celo
//
// In items.json: gd and usdt are prices (0 = not sold); streak, hours and level
// are what a player needs first; supply limits how many exist; boostHours,
// calmDays, shields and xpPercent are what a power-up or a spirit does.
const { ethers, network } = require("hardhat");
const items = require("./items.json");

const PROXY = "0x077AC6fAaE04B64b1CF8586F95D890491Bed04E7";
/** XP where each level begins. Keep the same as dapp/src/lib/game/stages.ts (a test checks). */
const LEVEL_XP = [0, 10_800, 54_000, 144_000, 324_000, 648_000, 1_152_000, 1_980_000, 3_240_000, 5_400_000];

const isPowerUp = (item) => Boolean(item.boostHours || item.calmDays || item.shields);

async function ownerOf(pet) {
  const owner = await pet.owner();
  if (network.name === "fork") {
    await network.provider.send("anvil_impersonateAccount", [owner]); // fails on a real network
    await network.provider.send("anvil_setBalance", [owner, "0x56BC75E2D63100000"]);
    return ethers.getSigner(owner);
  }
  if (network.name !== "celo") throw new Error("Use --network fork or --network celo");
  const [signer] = await ethers.getSigners();
  if (signer?.address.toLowerCase() !== owner.toLowerCase()) throw new Error(`Only the owner ${owner} can add items`);
  if (process.env.CONFIRM !== "items") throw new Error("This is the real network. Set CONFIRM=items to go ahead.");
  return signer;
}

async function main() {
  const readOnly = await ethers.getContractAt("FocusPet", PROXY);
  const pet = readOnly.connect(await ownerOf(readOnly));
  let sent = 0;
  const send = async (what, tx) => {
    const receipt = await (await tx).wait();
    if (receipt.status !== 1) throw new Error(`Failed: ${what}`);
    console.log(`  ${what}`);
    sent += 1;
  };

  // What setPower was last called with, from the contract's own record.
  const powers = {};
  const from = Number(process.env.FROM_BLOCK ?? (await ethers.provider.getBlockNumber()) - 5_000);
  for (const { args } of await pet.queryFilter(pet.filters.PowerSet(), Math.max(0, from)).catch(() => [])) {
    powers[args.item] = args.power.map(Number).join();
  }

  for (const item of items) {
    const terms = [
      ethers.parseEther(String(item.gd)),
      ethers.parseUnits(String(item.usdt), 6),
      BigInt(item.supply ?? 0),
      0n,
      [BigInt(item.streak ?? 0), BigInt(item.level ? LEVEL_XP[item.level - 1] : 0), BigInt((item.hours ?? 0) * 3_600)],
    ];
    const power = [item.boostHours ?? 0, item.calmDays ?? 0, item.shields ?? 0, item.xpPercent ?? 0];
    const setPower = async () => {
      if (power.some(Boolean) && powers[item.id] !== power.join()) await send(`${item.id}: power set`, pet.setPower(item.id, power));
    };

    const listed = await pet.getItem(item.id).catch(() => null);
    if (isPowerUp(item)) await setPower(); // creates it
    if (!listed && !isPowerUp(item)) {
      await send(`${item.id}: added`, pet.addCosmetic(item.id, ...terms));
    } else {
      const now = listed && [listed.gPrice, listed.usdtPrice, listed.maxSupply, listed.endsAt, [listed.needsStreak, listed.needsXp, listed.needsFocus]];
      if (String(now) !== String(terms)) await send(`${item.id}: price set`, pet.setItem(item.id, ...terms));
    }
    if (!isPowerUp(item)) await setPower();
  }
  console.log(sent ? `Done: ${sent} changes for ${items.length} items.` : `All ${items.length} items are up to date.`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
