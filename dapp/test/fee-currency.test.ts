import { describe, expect, it, vi } from "vitest";
import type { Address, PublicClient } from "viem";
import { FEE_CURRENCIES, USDT_FEE_CURRENCY } from "@/config/contracts";
import { sendDirectly, type SubmitContext } from "@/lib/game/submit";
import { chooseFeeCurrency, loadFeeOptions } from "@/lib/wallets/fee-currency";

const [USDT, USDM, USDC] = FEE_CURRENCIES;
const ME: Address = "0x00000000000000000000000000000000000000Aa";
const dollars = (n: number) => BigInt(Math.round(n * 1e6)) * 10n ** 12n;
const GAS = 250_000n;
const having = (usdt: number, usdm = 0, usdc = 0) => ({
  gasPrice: 10_200_000_000n, // $0.00255 for GAS
  balances: [{ currency: USDT, balance: dollars(usdt) }, { currency: USDM, balance: dollars(usdm) }, { currency: USDC, balance: dollars(usdc) }],
});

describe("the dollar that pays the network fee", () => {
  it("is USDT when there's enough", () => expect(chooseFeeCurrency(having(1, 5), GAS, true)).toBe(USDT));
  it("is another when USDT is nearly gone", () => {
    // A real player, right after hatching: $0.0039 in USDT and $0.66 in USDm.
    expect(chooseFeeCurrency(having(0.003877, 0.66), GAS, true)).toBe(USDM);
    expect(chooseFeeCurrency(having(0, 0, 0.2), GAS, true)).toBe(USDC);
  });
  it("still tries when it's just enough", () => expect(chooseFeeCurrency(having(0.004), GAS, true)).toBe(USDT));
  it("asks for cash when nothing covers it", () => {
    expect(() => chooseFeeCurrency(having(0.001, 0.001), GAS, true)).toThrow("Add a little cash");
  });
  it("never turns someone away on a guess", () => {
    expect(chooseFeeCurrency(having(0.001), GAS, false)).toBe(USDT);
    expect(chooseFeeCurrency(null, GAS, true)).toBe(USDT_FEE_CURRENCY);
  });
  it("is unknown when the network can't be reached", async () => {
    const client = { request: async () => { throw new Error("offline"); }, readContract: async () => 1n } as unknown as PublicClient;
    expect(await loadFeeOptions(client, ME)).toBeNull();
  });
  it("explains a refusal when the connection was too slow to check first", async () => {
    const refused = async (error: object, balance: number) => {
      const client = {
        estimateGas: async () => { throw new Error("timeout"); }, request: async () => "0x25ff7a600", readContract: async () => dollars(balance),
      };
      const wallet = { kind: "minipay", player: ME, sendTransaction: async () => { throw error; } };
      return sendDirectly({ wallet, client, onStage: () => {} } as unknown as SubmitContext, ME, "0x").catch((e: Error) => e.message);
    };
    expect(await refused(new Error("Internal error"), 0.0039)).toContain("Add a little cash");
    expect(await refused(new Error("Internal error"), 1)).toBe("Internal error");
    expect(await refused(Object.assign(new Error("no"), { code: -32604 }), 0.0039)).toBe("no");
  });
  it("only matters in MiniPay", async () => {
    for (const kind of ["minipay", "valora", "browser"] as const) {
      const sendTransaction = vi.fn<(tx: object) => Promise<string>>(async () => "0x12");
      const client = {
        estimateGas: async () => 130_000n, request: async () => "0x25ff7a600", waitForTransactionReceipt: async () => ({ status: "success" }),
        readContract: async ({ address }: { address: Address }) => dollars(address === USDM ? 0.66 : 0.003),
      };
      await sendDirectly({ wallet: { kind, player: ME, sendTransaction }, client, onStage: () => {} } as unknown as SubmitContext, ME, "0x");
      expect(sendTransaction.mock.calls[0][0]).toMatchObject({ feeCurrency: kind === "minipay" ? USDM : undefined });
    }
  });
});
