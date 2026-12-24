// The link to GoodDollar's face check. The player signs GoodDollar's own message,
// goes to its site, and comes back here when it's done. We never see their face.
import { compressToEncodedURIComponent } from "lz-string";
import { celo } from "viem/chains";
import type { PlayerWallet } from "@/lib/wallets/player-wallet";

const FACE_CHECK_URL = "https://goodid.gooddollar.org";

/** GoodDollar checks the signature against exactly these words. */
const messageFor = (account: string) => `Sign this message to request verifying your account ${account} and to create your own secret unique identifier for your anonymized record.
You can use this identifier in the future to delete this anonymized record.
WARNING: do not sign this message unless you trust the website/application requesting this signature.`;

export async function faceCheckLink(wallet: Pick<PlayerWallet, "player" | "signMessage">, returnTo: string): Promise<string> {
  const request = {
    account: wallet.player,
    nonce: Math.floor(Date.now() / 1000).toString(),
    fvsig: await wallet.signMessage(messageFor(wallet.player)),
    chain: celo.id,
    rdu: returnTo,
  };
  // The encoding uses "+", which only stays a "+" when it's escaped.
  const url = new URL(FACE_CHECK_URL);
  url.searchParams.append("lz", compressToEncodedURIComponent(JSON.stringify(request)));
  return url.toString();
}

/** What GoodDollar added to our address on the way back: true, false or nothing. */
export function faceCheckResult(search: string): boolean | null {
  const result = new URLSearchParams(search).get("isVerified");
  return result === null ? null : result === "true";
}
