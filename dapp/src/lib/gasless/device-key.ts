// The key this device uses to save sessions, names and outfits without a wallet
// popup. The player approves it once. It can't move tokens, so keeping it in
// localStorage risks progress at worst, never money.
import { isHex, type Address, type Hex } from "viem";
import { generatePrivateKey, privateKeyToAccount, type PrivateKeyAccount } from "viem/accounts";
import { readJson, removeKey, writeJson } from "@/lib/storage";

/** Shorter than the contract's 90-day limit, so a wrong device clock can't exceed it. */
const KEY_LIFE_SECONDS = 60 * 24 * 60 * 60;
/** Renew a little early instead of failing at the last moment. */
const RENEW_BEFORE_SECONDS = 10 * 60;

export interface DeviceKey {
  account: PrivateKeyAccount;
  /** Unix seconds. */
  validUntil: number;
}

const storageKey = (forwarder: Address, player: Address) =>
  `focuspet.device-key.${forwarder}.${player}`.toLowerCase();

const nowSeconds = () => Math.floor(Date.now() / 1000);

export function createDeviceKey(): DeviceKey & { privateKey: Hex } {
  const privateKey = generatePrivateKey();
  return { privateKey, account: privateKeyToAccount(privateKey), validUntil: nowSeconds() + KEY_LIFE_SECONDS };
}

/** The approved key for this player on this device, if it still has time left. */
export function loadDeviceKey(forwarder: Address, player: Address): DeviceKey | null {
  const saved = readJson(storageKey(forwarder, player)) as { privateKey?: unknown; validUntil?: unknown } | null;
  if (!saved || !isHex(saved.privateKey) || saved.privateKey.length !== 66 || typeof saved.validUntil !== "number") return null;
  if (saved.validUntil - RENEW_BEFORE_SECONDS <= nowSeconds()) return null;
  return { account: privateKeyToAccount(saved.privateKey), validUntil: saved.validUntil };
}

export function saveDeviceKey(forwarder: Address, player: Address, key: { privateKey: Hex; validUntil: number }): void {
  writeJson(storageKey(forwarder, player), { privateKey: key.privateKey, validUntil: key.validUntil });
}

export function forgetDeviceKey(forwarder: Address, player: Address): void {
  removeKey(storageKey(forwarder, player));
}
