// Which sign-in this browser used last. It lets the app load a wallet's code
// only for people who use that wallet, and know at once whether to wait for a
// session to come back or show the sign-in screen.
import { readJson, removeKey, writeJson } from "@/lib/storage";
import { isWalletKind, type WalletKind } from "./types";

const KEY = "focuspet.signed-in-with";

export function signedInWith(): WalletKind | null {
  const kind = readJson(KEY);
  return isWalletKind(kind) ? kind : null;
}

export function rememberSignIn(kind: WalletKind | null): void {
  if (kind) writeJson(KEY, kind);
  else removeKey(KEY);
}
