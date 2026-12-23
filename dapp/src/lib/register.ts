import type { Address } from "viem";
import { readJson, writeJson } from "./storage";
import type { WalletKind } from "./wallets/types";

const KEY = "focuspet.registered";

/** Tells the server which wallet a new player came with, once per address. */
export async function registerPlayer(player: Address, kind: WalletKind): Promise<void> {
  if (readJson(KEY) === player) return;
  const response = await fetch("/api/auth/register-user", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ walletAddress: player, authType: kind }),
  });
  if (response.ok) writeJson(KEY, player);
}
