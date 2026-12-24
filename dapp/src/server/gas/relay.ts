import "server-only";
import { concat, type Hash } from "viem";
import { ATTRIBUTION_SUFFIX } from "@/config/contracts";
import { contractErrorName, revertData } from "@/lib/errors";
import { LIMITS, MAX_GAS, type GasConfig } from "./config";
import { GasError } from "./errors";
import { requireVerified } from "./identity";
import type { GasStore } from "./store";
import { parseRelayRequest } from "./validate";
import type { GasWallet } from "./wallet";

export interface GasContext {
  config: GasConfig;
  store: GasStore;
  wallet: GasWallet;
}

/** Pays for one signed request and returns its transaction hash. */
export async function relay({ config, store, wallet }: GasContext, input: unknown, ip: string): Promise<Hash> {
  const request = parseRelayRequest(input);

  // A retry after a dropped connection gets the transaction already sent.
  const sent = await store.findHash(request.id);
  if (sent) return sent as Hash;

  if (request.needsVerified) await requireVerified(wallet.publicClient, request.player);

  const data = concat([request.data, ATTRIBUTION_SUFFIX]);

  // Run it first without sending. A request the contract would refuse costs nothing.
  const [gas, fees] = await Promise.all([
    wallet.publicClient
      .estimateGas({ account: wallet.address, to: config.forwarder, data })
      .catch((error: unknown) => {
        const reverted = revertData(error);
        const name = reverted && contractErrorName(reverted);
        // The owner has switched gasless off in the contract.
        if (name === "ERC2771UntrustfulTarget") throw new GasError("UNAVAILABLE", "switched off");
        if (reverted) throw new GasError("REJECTED", name ?? "Unknown");
        if (/revert/i.test(String(error))) throw new GasError("REJECTED", "Unknown");
        throw error;
      }),
    wallet.fees(),
  ]);
  if (gas > MAX_GAS) throw new GasError("INVALID_REQUEST", "uses too much gas");

  const kind = request.approvesKey ? "join" : "relay";
  const reservation = await store.reserve({
    id: request.id,
    kind,
    player: request.player.toLowerCase(),
    ip,
    cost: gas * fees.maxFeePerGas,
    dailyBudget: request.approvesKey ? config.dailyJoinBudget : config.dailyGasBudget,
    ...LIMITS[kind],
  });
  if (reservation.status === "duplicate") {
    if (reservation.hash) return reservation.hash as Hash;
    throw new GasError("UNAVAILABLE", "already being sent");
  }
  if (reservation.status === "limited") throw new GasError("LIMIT_REACHED");
  if (reservation.status === "over-budget") {
    console.error(`[gas] DAILY BUDGET REACHED (${kind}): raise it if this is real use`);
    throw new GasError("UNAVAILABLE", "over budget");
  }

  let hash: Hash;
  try {
    hash = await wallet.send({ to: config.forwarder, data, gas: (gas * 125n) / 100n + 20_000n, ...fees });
  } catch (error) {
    await store.cancel(request.id).catch(() => {});
    throw error;
  }
  // It is on its way, so the player gets the hash even if saving it fails.
  await store.setHash(request.id, hash).catch((e) => console.error("[gas] could not save hash", e));
  return hash;
}
