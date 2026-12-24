// Whether GoodDollar has checked that a wallet belongs to a real person. The
// answer is on the blockchain. A check lasts a while and then has to be done
// again, so "never did it" and "ran out" are told apart.
import { parseAbi, zeroAddress, type Address, type PublicClient } from "viem";

export const IDENTITY_ADDRESS: Address = "0xC361A6E67822a0EDc17D899227dd9FC50BD62F42";

export const identityAbi = parseAbi([
  // The verified wallet this one belongs to (often itself), or zero.
  "function getWhitelistedRoot(address account) view returns (address)",
  "function identities(address account) view returns (uint256 dateAuthenticated, uint256 dateAdded, string did, uint256 whitelistedOnChainId, uint8 status, uint32 authCount)",
  // The wallet this one is linked to. Unlike the root, it stays when a check runs out.
  "function connectedAccounts(address account) view returns (address)",
  // How many days a check lasts. They take turns: a short one, then a long one.
  "function reverifyDaysOptions(uint256 index) view returns (uint256)",
]);

const DAY = 24 * 60 * 60;
const BLOCKED = 255;
/** GoodDollar gives everyone checked before this moment the longest time. */
const LONGEST_IF_BEFORE = 1_772_697_574;

export interface Identity {
  state: "verified" | "never" | "ended" | "blocked";
  /** Unix seconds, or null when it isn't known. */
  until: number | null;
  /** Verified through another wallet, which is the one that has to renew it. */
  linked: boolean;
}

interface Answers {
  root: Address;
  linkedTo: Address;
  dateAuthenticated: bigint;
  status: number;
  authCount: number;
  /** Days: the short check, then the long one. */
  lasts: readonly number[];
}

export function readAnswers({ root, linkedTo, dateAuthenticated, status, authCount, lasts }: Answers, now: number): Identity {
  const linked = linkedTo !== zeroAddress;
  if (root === zeroAddress) {
    if (status === BLOCKED) return { state: "blocked", until: null, linked };
    return { state: dateAuthenticated > 0n ? "ended" : "never", until: null, linked };
  }
  const longest = lasts.length - 1;
  const days = lasts[Number(dateAuthenticated) < LONGEST_IF_BEFORE ? longest : Math.min(authCount, longest)];
  const until = days === undefined ? 0 : Number(dateAuthenticated) + days * DAY;
  // The contract has the last word, whatever our own sum says.
  return { state: "verified", until: until > now ? until : null, linked };
}

export async function readIdentity(client: PublicClient, account: Address): Promise<Identity> {
  const identity = { address: IDENTITY_ADDRESS, abi: identityAbi } as const;
  const days = (index: bigint) => client.readContract({ ...identity, functionName: "reverifyDaysOptions", args: [index] }).then(Number, () => null);
  const record = (address: Address) => client.readContract({ ...identity, functionName: "identities", args: [address] });

  const [root, linkedTo, own, first, later] = await Promise.all([
    client.readContract({ ...identity, functionName: "getWhitelistedRoot", args: [account] }),
    client.readContract({ ...identity, functionName: "connectedAccounts", args: [account] }),
    record(account),
    days(0n),
    days(1n),
  ]);
  const holder = root !== zeroAddress ? root : linkedTo !== zeroAddress ? linkedTo : account;
  const [dateAuthenticated, , , , status, authCount] = holder === account ? own : await record(holder);
  const lasts = [first, later].filter((d) => d !== null);
  return readAnswers({ root, linkedTo, dateAuthenticated, status, authCount, lasts }, Math.floor(Date.now() / 1000));
}
