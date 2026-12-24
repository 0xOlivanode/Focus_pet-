import "server-only";
import { encodeFunctionData, getAddress, isAddress, type Address, type Hash } from "viem";
import { GDOLLAR_FAUCET_ADDRESS } from "@/config/contracts";
import { CLAIM_GAS, faucetAbi, readDailyClaim } from "@/lib/daily-claim";
import { LIMITS, MAX_GAS } from "./config";
import { GasError } from "./errors";
import { requireVerified } from "./identity";
import type { GasContext } from "./relay";

/** Asking again within this time gets the same transaction. GoodDollar allows three a day. */
const ONCE_PER_MS = 10 * 60 * 1000;

function parsePlayer(input: unknown): Address {
  const player = (input as { player?: unknown } | null)?.player;
  if (typeof player !== "string" || !isAddress(player, { strict: false })) throw new GasError("INVALID_REQUEST", "bad address");
  return getAddress(player);
}

/**
 * The daily G$ goes to whoever sends the claim, so the player's own wallet has
 * to send it, and email wallets hold no CELO for the fee. GoodDollar gives
 * verified people that CELO and pays us back for asking, so this costs very
 * little. Null when the wallet has enough already.
 */
export async function claimFee({ config, store, wallet }: GasContext, input: unknown, ip: string): Promise<Hash | null> {
  const player = parsePlayer(input);
  const client = wallet.publicClient;
  await requireVerified(client, player);

  const [balance, fees, { ready }] = await Promise.all([client.getBalance({ address: player }), wallet.fees(), readDailyClaim(client, player)]);
  if (balance >= CLAIM_GAS * fees.maxFeePerGas) return null;
  if (ready === 0n) throw new GasError("REJECTED", "AlreadyClaimed");

  const id = `claim-fee:${player.toLowerCase()}:${Math.floor(Date.now() / ONCE_PER_MS)}`;
  const sent = await store.findHash(id);
  if (sent) return sent as Hash;

  const data = encodeFunctionData({ abi: faucetAbi, functionName: "topWallet", args: [player] });
  const gas = await client.estimateGas({ account: wallet.address, to: GDOLLAR_FAUCET_ADDRESS, data }).catch((error: unknown) => {
    // Used up for today, or the wallet this one is linked to has CELO of its own.
    if (/revert/i.test(String(error))) throw new GasError("REJECTED", "NoFeeHelp");
    throw error;
  });
  if (gas > MAX_GAS) throw new GasError("UNAVAILABLE", "uses too much gas");

  const reservation = await store.reserve({
    id, kind: "relay", player: player.toLowerCase(), ip, cost: gas * fees.maxFeePerGas, dailyBudget: config.dailyGasBudget, ...LIMITS.relay,
  });
  if (reservation.status === "duplicate") {
    if (reservation.hash) return reservation.hash as Hash;
    throw new GasError("UNAVAILABLE", "already being sent");
  }
  if (reservation.status === "limited") throw new GasError("LIMIT_REACHED");
  if (reservation.status === "over-budget") {
    console.error("[gas] DAILY BUDGET REACHED (claim-fee): raise it if this is real use");
    throw new GasError("UNAVAILABLE", "over budget");
  }

  let hash: Hash;
  try {
    hash = await wallet.send({ to: GDOLLAR_FAUCET_ADDRESS, data, gas: (gas * 125n) / 100n + 20_000n, ...fees });
  } catch (error) {
    await store.cancel(id).catch(() => {});
    throw error;
  }
  await store.setHash(id, hash).catch((e) => console.error("[gas] could not save hash", e));
  return hash;
}
