// The free G$ GoodDollar gives every verified person each day: how much is ready
// and when. Used by the app and the server. Claiming it is in game/claim-daily.
import { isAddressEqual, parseAbi, parseEventLogs, zeroAddress, type Address, type PublicClient, type TransactionReceipt } from "viem";
import { GDOLLAR_ADDRESS, GDOLLAR_UBI_ADDRESS } from "@/config/contracts";
import { IDENTITY_ADDRESS, identityAbi } from "@/lib/verification/identity";

export const DAILY_CLAIM_QUERY = "daily-claim";

export const ubiAbi = parseAbi([
  "function claim() returns (bool)",
  "function checkEntitlement(address member) view returns (uint256)",
]);
export const faucetAbi = parseAbi(["function topWallet(address user) payable"]);
const transferAbi = parseAbi(["event Transfer(address indexed from, address indexed to, uint256 value)"]);

/** More than a claim uses, with room for the wallet's own safety margin. */
export const CLAIM_GAS = 600_000n;

const DAY = 24 * 60 * 60;
/** GoodDollar's day starts at noon UTC. */
const DAY_STARTS_AT = 12 * 60 * 60;

/** When the next G$ is ready, in Unix seconds. */
export const nextClaimAt = (now: number): number => (Math.floor((now - DAY_STARTS_AT) / DAY) + 1) * DAY + DAY_STARTS_AT;

export interface DailyClaim {
  /** What can be claimed right now. Zero once it has been. */
  ready: bigint;
}

export async function readDailyClaim(client: Pick<PublicClient, "readContract">, player: Address): Promise<DailyClaim> {
  // Someone with several linked wallets still claims once a day.
  const root = await client.readContract({ address: IDENTITY_ADDRESS, abi: identityAbi, functionName: "getWhitelistedRoot", args: [player] });
  if (root === zeroAddress) return { ready: 0n };
  return { ready: await client.readContract({ address: GDOLLAR_UBI_ADDRESS, abi: ubiAbi, functionName: "checkEntitlement", args: [root] }) };
}

/** What a claim paid out, or null if it paid nothing. */
export function claimedAmount(receipt: Pick<TransactionReceipt, "logs">, player: Address): bigint | null {
  const paid = parseEventLogs({ abi: transferAbi, logs: receipt.logs }).find((log) =>
    isAddressEqual(log.address, GDOLLAR_ADDRESS) && isAddressEqual(log.args.from, GDOLLAR_UBI_ADDRESS) && isAddressEqual(log.args.to, player));
  return paid?.args.value ?? null;
}
