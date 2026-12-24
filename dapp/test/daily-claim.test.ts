import { encodeAbiParameters, encodeEventTopics, parseAbi, zeroAddress, type Address, type Log } from "viem";
import { describe, expect, it, vi } from "vitest";
import { GDOLLAR_ADDRESS, GDOLLAR_FAUCET_ADDRESS, GDOLLAR_UBI_ADDRESS } from "@/config/contracts";
import { claimedAmount, nextClaimAt } from "@/lib/daily-claim";
import { claimFee } from "@/server/gas/claim-fee";
import { MemoryGasStore } from "@/server/gas/memory-store";
import type { GasContext } from "@/server/gas/relay";

const at = (iso: string) => Date.parse(iso) / 1000;
const ME: Address = "0x00000000000000000000000000000000000000AA";
const transfer = parseAbi(["event Transfer(address indexed from, address indexed to, uint256 value)"]);
const log = (address: Address, from: Address, to: Address, value: bigint) =>
  ({ address, topics: encodeEventTopics({ abi: transfer, args: { from, to } }), data: encodeAbiParameters([{ type: "uint256" }], [value]) }) as unknown as Log<bigint, number, false>;

describe("the daily G$", () => {
  it("is ready again at noon UTC", () => {
    expect(nextClaimAt(at("2026-12-24T11:59:59Z"))).toBe(at("2026-12-24T12:00:00Z"));
    expect(nextClaimAt(at("2026-12-24T12:00:00Z"))).toBe(at("2026-12-25T12:00:00Z"));
    expect(nextClaimAt(at("2026-12-24T23:00:00Z"))).toBe(at("2026-12-25T12:00:00Z"));
  });
  it("counts only G$ that GoodDollar paid to this player", () => {
    const logs = [log(ME, GDOLLAR_UBI_ADDRESS, ME, 1n), log(GDOLLAR_ADDRESS, zeroAddress, ME, 2n), log(GDOLLAR_ADDRESS, GDOLLAR_UBI_ADDRESS, zeroAddress, 3n)];
    expect(claimedAmount({ logs }, ME)).toBeNull();
    expect(claimedAmount({ logs: [...logs, log(GDOLLAR_ADDRESS, GDOLLAR_UBI_ADDRESS, ME, 4n)] }, ME)).toBe(4n);
  });
});

/** Each test has its own player: the server remembers who is verified. */
let count = 0;
function setup({ verified = true, ready = 5n, balance = 0n, refuses = false, budget = 10n ** 18n } = {}) {
  const player = `0x${(++count).toString(16).padStart(40, "0")}` as Address;
  const send = vi.fn(async () => `0x${"ab".repeat(32)}`);
  const context = {
    config: { dailyGasBudget: budget },
    store: new MemoryGasStore(),
    wallet: {
      address: ME,
      send,
      fees: async () => ({ maxFeePerGas: 200n * 10n ** 9n, maxPriorityFeePerGas: 1n }),
      publicClient: {
        readContract: async ({ functionName }: { functionName: string }) => (functionName === "getWhitelistedRoot" ? (verified ? player : zeroAddress) : ready),
        getBalance: async () => balance,
        estimateGas: async () => { if (refuses) throw new Error("execution reverted: low toTop"); return 200_000n; },
      },
    },
  } as unknown as GasContext;
  return { player, send, ask: (body: unknown = { player }) => claimFee(context, body, "ip") };
}

describe("help with the fee for a claim", () => {
  it("asks GoodDollar's faucet once, however often it is asked", async () => {
    const { ask, send, player } = setup();
    const hashes = [await ask(), await ask(), await ask({ player: player.toUpperCase().replace("0X", "0x") })];
    expect(new Set(hashes).size).toBe(1);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ to: GDOLLAR_FAUCET_ADDRESS }));
  });
  it("does nothing for a wallet that has enough", async () => {
    const { ask, send } = setup({ balance: 10n ** 18n });
    expect(await ask()).toBeNull();
    expect(send).not.toHaveBeenCalled();
  });
  it.each([
    ["someone who isn't verified", { verified: false }, "NOT_VERIFIED"],
    ["someone who claimed today", { ready: 0n }, "REJECTED"],
    ["a wallet the faucet refuses", { refuses: true }, "REJECTED"],
    ["anyone once the budget is spent", { budget: 1n }, "UNAVAILABLE"],
  ])("refuses %s", async (_, options, code) => {
    const { ask, send } = setup(options);
    await expect(ask()).rejects.toMatchObject({ code });
    expect(send).not.toHaveBeenCalled();
  });
  it.each([null, {}, { player: 5 }, { player: "0x12" }, { player: "me" }])("refuses %j", async (body) => {
    await expect(setup().ask(body)).rejects.toMatchObject({ code: "INVALID_REQUEST" });
  });
});
