import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toFunctionSelector, type Address, type PublicClient } from "viem";
import { ALL_ITEMS } from "@/config/items";
import { hasOldFunction } from "@/lib/game/actions";
import { formatShortfall } from "@/lib/format";
import { allowUsdt, sendDirectly, submitFreeAction, submitPurchase, type SubmitContext } from "@/lib/game/submit";
import type { WalletKind } from "@/lib/wallets/types";

const ME: Address = "0x00000000000000000000000000000000000000Aa";
const never = () => new Promise<never>(() => {});

function setup(kind: WalletKind, client: object) {
  const sent: { at: number; gas: bigint }[] = [];
  const start = Date.now();
  const context = {
    wallet: { kind, player: ME, sendTransaction: async ({ gas }: { gas: bigint }) => { sent.push({ at: Date.now() - start, gas }); return "0x12"; } },
    client: { waitForTransactionReceipt: async () => ({ status: "success" }), ...client } as unknown as PublicClient,
    onStage: () => {},
  } as unknown as SubmitContext;
  return { context, sent };
}

describe("asking MiniPay", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it("doesn't wait for a slow connection", async () => {
    const { context, sent } = setup("minipay", { estimateGas: never });
    const done = sendDirectly(context, ME, "0x");
    await vi.advanceTimersByTimeAsync(2_000);
    await done;
    expect(sent).toHaveLength(1);
    expect(sent[0].gas).toBeGreaterThan(600_000n);
  });
  it("allows a payment within three seconds of the tap, whatever the network does", async () => {
    let answers = false;
    const { context, sent } = setup("minipay", { estimateGas: never, readContract: () => (answers ? Promise.resolve(250_000n) : never()) });
    const done = allowUsdt(context, 250_000n);
    await vi.advanceTimersByTimeAsync(3_000);
    expect(sent).toHaveLength(1);
    answers = true;
    void done;
  });
  it("still counts as allowed if checking it fails afterwards", async () => {
    const { context, sent } = setup("minipay", { estimateGas: async () => 50_000n, readContract: async () => { throw new Error("offline"); } });
    const done = allowUsdt(context, 250_000n);
    await vi.advanceTimersByTimeAsync(20_000);
    await expect(done).resolves.toBeUndefined();
    expect(sent).toHaveLength(1);
  });
  it("asks again when a node hasn't seen the approval yet", async () => {
    const estimateGas = vi.fn().mockRejectedValueOnce(new Error("execution reverted: insufficient allowance")).mockResolvedValue(100_000n);
    const { context, sent } = setup("minipay", { estimateGas });
    const done = sendDirectly(context, ME, "0x");
    await vi.advanceTimersByTimeAsync(600);
    await done;
    expect(sent).toHaveLength(1);
  });
  it("never sends what the contract would refuse", async () => {
    const { context, sent } = setup("minipay", { estimateGas: async () => { throw new Error("execution reverted: SoldOut"); } });
    await expect(sendDirectly(context, ME, "0x")).rejects.toThrow("SoldOut");
    expect(sent).toHaveLength(0);
  });
  it("other wallets wait for the check", async () => {
    const { context, sent } = setup("valora", { estimateGas: never });
    void sendDirectly(context, ME, "0x");
    await vi.advanceTimersByTimeAsync(10_000);
    expect(sent).toHaveLength(0);
  });
});

it("says enough when someone needs more", () => {
  expect(formatShortfall(1n, "USDT")).toBe("$0.01");
  expect(formatShortfall(10_000n, "USDT")).toBe("$0.01");
  expect(formatShortfall(10_001n, "USDT")).toBe("$0.02");
});

describe("which contract functions a wallet is sent", () => {
  const sentBy = async (kind: WalletKind) => {
    const data: string[] = [];
    const { context } = setup(kind, { estimateGas: async () => 1n });
    context.wallet.sendTransaction = async (tx) => { data.push(tx.data.slice(0, 10)); return "0x12"; };
    await submitFreeAction(context, { type: "hatch" });
    await submitPurchase(context, { itemId: "REVIVE", price: 250_000n, currency: "USDT" });
    await submitPurchase(context, { itemId: "v2_bucket", price: 900_000n, currency: "USDT" });
    return data;
  };
  it("MiniPay isn't offered what they can't sell", () => {
    const hidden = ALL_ITEMS.filter((item) => !hasOldFunction(item)).map((item) => item.id);
    expect(hidden).toEqual(["v2_pw_week", "v2_pw_trio", "v2_pw_cryo", "v2_pw_away", "v2_pw_exam", "STREAK_REPAIR"]);
  });
  it("MiniPay only gets the ones it knows", async () => {
    expect(await sentBy("minipay")).toEqual(["focusSession(uint256)", "revivePetWithUSDT()", "buyCosmeticWithUSDT(string,uint256)"].map(toFunctionSelector));
  });
});
