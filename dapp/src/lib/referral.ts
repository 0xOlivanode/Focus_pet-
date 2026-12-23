// Remembers who invited a player until they hatch their pet, when the contract
// records it. Kept on the server too, in case they come back on another device.
import { isAddress, isAddressEqual, zeroAddress, type Address, type PublicClient } from "viem";
import { focusPetAbi } from "@/config/abi/focus-pet";
import { CONTRACT_ADDRESS } from "@/config/contracts";

const KEY = "focuspet_referrer";

export const inviteLink = (origin: string, player: Address) => `${origin}/app?ref=${player}`;

/** Keep the inviter from a link like /app?ref=0x… */
export function rememberInviter(search: string): void {
  const inviter = new URLSearchParams(search).get("ref");
  if (!inviter || !isAddress(inviter)) return;
  try {
    localStorage.setItem(KEY, inviter);
  } catch {
    // Storage is blocked; the invite just won't count.
  }
}

function rememberedInviter(): Address | null {
  try {
    const inviter = localStorage.getItem(KEY);
    return inviter && isAddress(inviter) ? inviter : null;
  } catch {
    return null;
  }
}

/** Save it on the server. The first inviter counts. */
export async function saveInviter(player: Address): Promise<void> {
  const inviter = rememberedInviter();
  if (!inviter || isAddressEqual(inviter, player)) return;
  const response = await fetch("/api/referrals", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ invitee: player, inviter }),
  });
  if (response.ok) localStorage.removeItem(KEY);
}

/** Who invited this player, if the contract would accept them. Never holds up hatching. */
export async function findReferrer(client: PublicClient, player: Address): Promise<Address | undefined> {
  try {
    const response = await fetch(`/api/referrals?address=${player}`, { signal: AbortSignal.timeout(4_000) });
    const { inviter } = (await response.json()) as { inviter?: string };
    const referrer = inviter && isAddress(inviter) && inviter !== zeroAddress ? inviter : rememberedInviter();
    if (!referrer || isAddressEqual(referrer, player)) return undefined;
    const pet = await client.readContract({ address: CONTRACT_ADDRESS, abi: focusPetAbi, functionName: "pets", args: [referrer] });
    return pet[3] > 0n ? referrer : undefined; // they need a pet of their own
  } catch {
    return undefined;
  }
}
