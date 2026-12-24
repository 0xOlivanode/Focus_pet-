// Claims the free daily G$. GoodDollar pays whichever wallet sends the claim, so
// the player's own wallet always sends it.
import { encodeFunctionData } from "viem";
import { GDOLLAR_UBI_ADDRESS } from "@/config/contracts";
import { claimedAmount, readDailyClaim, ubiAbi } from "@/lib/daily-claim";
import { notVerified, PlayerError } from "@/lib/errors";
import { askForClaimFee, RelayError } from "@/lib/gasless/relay-client";
import { isMagicKind } from "@/lib/wallets/types";
import { sendDirectly, type SubmitContext } from "./submit";

const BALANCE_CHECKS = 10;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function explain(error: unknown): unknown {
  if (!(error instanceof RelayError)) return error;
  if (error.code === "NOT_VERIFIED") return notVerified();
  if (error.reason === "NoFeeHelp") {
    return new PlayerError("busy", "GoodDollar can't cover the network fee for this wallet right now. Try again tomorrow, or claim with the wallet you first verified.", "NoFeeHelp");
  }
  return new PlayerError("busy", "We can't get the network fee covered right now. Please try again in a few minutes.");
}

/** Email and Google wallets hold no CELO. GoodDollar sends them enough for the fee. */
async function getFee({ wallet, client, onStage }: SubmitContext): Promise<void> {
  onStage("preparing");
  const before = await client.getBalance({ address: wallet.player });
  const hash = await askForClaimFee(wallet.player).catch((error: unknown) => { throw explain(error); });
  if (!hash) return;
  const receipt = await client.waitForTransactionReceipt({ hash, timeout: 60_000, pollingInterval: 1_000 }).catch(() => null);
  if (receipt?.status !== "success") throw explain(new RelayError("UNAVAILABLE"));
  // The next request may reach a node that is a moment behind.
  for (let i = 0; i < BALANCE_CHECKS && (await client.getBalance({ address: wallet.player })) <= before; i++) await wait(1_000);
}

/** Claims today's G$. Returns the amount, or null if it was claimed already. */
export async function claimDailyG(context: SubmitContext): Promise<bigint | null> {
  const { client, wallet } = context;
  // Claiming twice wouldn't fail, only cost a fee.
  const { ready } = await readDailyClaim(client, wallet.player);
  if (ready === 0n) return null;
  if (isMagicKind(wallet.kind)) await getFee(context);
  const receipt = await sendDirectly(context, GDOLLAR_UBI_ADDRESS, encodeFunctionData({ abi: ubiAbi, functionName: "claim" }));
  return claimedAmount(receipt, wallet.player);
}
