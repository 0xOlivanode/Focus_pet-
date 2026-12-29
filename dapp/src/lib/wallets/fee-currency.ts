// Which dollar a MiniPay player pays the network fee with. MiniPay takes it from
// the one we name, even if the player has too little of it and plenty of another.
import { erc20Abi, type Address, type PublicClient } from "viem";
import { FEE_CURRENCIES, USDT_FEE_CURRENCY } from "@/config/contracts";
import { PlayerError, toPlayerError } from "@/lib/errors";

/** What the player has in each dollar, and what one unit of gas costs. All in 18 decimals. */
export interface FeeOptions {
  balances: { currency: Address; balance: bigint }[];
  gasPrice: bigint;
}

/** Null if it can't be found out right now. */
export async function loadFeeOptions(client: PublicClient, player: Address): Promise<FeeOptions | null> {
  try {
    const [gasPrice, ...balances] = await Promise.all([
      // Celo's nodes take a currency here. All of these are dollars, so one price does for each.
      client.request({ method: "eth_gasPrice", params: [USDT_FEE_CURRENCY] } as never) as Promise<string>,
      ...FEE_CURRENCIES.map(async (currency) => ({
        currency,
        balance: await client.readContract({ address: currency, abi: erc20Abi, functionName: "balanceOf", args: [player] }),
      })),
    ]);
    return { gasPrice: BigInt(gasPrice), balances };
  } catch {
    return null;
  }
}

const noFee = () => new PlayerError("funds", "You need about a cent for the network fee. Add a little cash and try again.", "NO_FEE");

const largest = ({ balances }: FeeOptions) => balances.reduce((a, b) => (b.balance > a.balance ? b : a));

/**
 * USDT when there's comfortably enough, otherwise the dollar they have most of.
 * MiniPay sets aside more than today's price, hence twice the cost. When no
 * dollar covers even the plain cost, the network would refuse: say so instead.
 */
export function chooseFeeCurrency(options: FeeOptions | null, gas: bigint, gasIsKnown: boolean): Address {
  if (!options) return USDT_FEE_CURRENCY;
  const cost = gas * options.gasPrice;
  const usdt = options.balances.find((b) => b.currency === USDT_FEE_CURRENCY);
  if (usdt && usdt.balance >= cost * 2n) return usdt.currency;
  const most = largest(options);
  if (gasIsKnown && most.balance < cost) throw noFee();
  return most.currency;
}

/** MiniPay doesn't say why it refused. If the fee explains it, this does; otherwise it gives back the same error. */
export async function explainRefusal(client: PublicClient, player: Address, gas: bigint, error: unknown): Promise<unknown> {
  if (toPlayerError(error).kind !== "unknown") return error;
  const options = await loadFeeOptions(client, player);
  return options && largest(options).balance < gas * options.gasPrice ? noFee() : error;
}
