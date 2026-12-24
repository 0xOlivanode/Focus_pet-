import "server-only";
import { zeroAddress, type Address } from "viem";
import { IDENTITY_ADDRESS, identityAbi } from "@/lib/verification/identity";
import { GasError } from "./errors";
import type { GasWallet } from "./wallet";

const REMEMBER_MS = 60_000;
const MOST_REMEMBERED = 5_000;
const verified = new Map<Address, number>();

/**
 * Refuses players GoodDollar hasn't verified. If GoodDollar's contract can't be
 * read this throws too: nobody gets in because a check failed.
 */
export async function requireVerified(client: GasWallet["publicClient"], player: Address): Promise<void> {
  const checkedAt = verified.get(player);
  if (checkedAt !== undefined && Date.now() - checkedAt < REMEMBER_MS) return;
  const root = await client.readContract({ address: IDENTITY_ADDRESS, abi: identityAbi, functionName: "getWhitelistedRoot", args: [player] });
  if (root === zeroAddress) {
    verified.delete(player);
    throw new GasError("NOT_VERIFIED");
  }
  if (verified.size >= MOST_REMEMBERED) verified.clear();
  verified.set(player, Date.now());
}
