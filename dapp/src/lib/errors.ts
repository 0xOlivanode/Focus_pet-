// Turns anything that can go wrong into words a player can act on. Raw wallet
// and contract messages go to the console, never to the screen.
import { BaseError, ContractFunctionRevertedError, decodeErrorResult, isHex, type Hex } from "viem";
import { focusForwarderAbi } from "@/config/abi/focus-forwarder";
import { focusPetAbi } from "@/config/abi/focus-pet";

export type ErrorKind = "cancelled" | "funds" | "network" | "rejected" | "busy" | "unknown";

/** An error whose message is written for the player. */
export class PlayerError extends Error {
  constructor(
    readonly kind: ErrorKind,
    message: string,
    /** The contract's error name or the server's code, when there is one. */
    readonly code?: string,
  ) {
    super(message);
    this.name = "PlayerError";
  }
}

/** Playing outside MiniPay needs GoodDollar's face check. */
export const notVerified = () => new PlayerError("rejected", "Verify with GoodDollar first. You can do it on the home page.", "NOT_VERIFIED");

const CONTRACT_MESSAGES: Record<string, string> = {
  UsernameTaken: "That name is taken. Try another one.",
  InvalidUsername: "Names need 3 to 32 letters, numbers or underscores.",
  PetNameTooLong: "That pet name is too long.",
  NoPetFound: "Hatch your pet first.",
  AlreadyHaveAPet: "You already have a pet. Refresh to see it.",
  SessionOverlapsAnother: "That time has already been saved.",
  InvalidSessionLength: "Sessions can be 30 seconds to 2 hours long.",
  PriceTooLow: "The price just changed. Check the new one and try again.",
  WrongAmount: "The price just changed. Check the new one and try again.",
  ShopIsPaused: "The shop is taking a short break. Try again later.",
  NotForSale: "This item isn't for sale right now.",
  NoLongerAvailable: "This item is no longer available.",
  SoldOut: "This item just sold out.",
  AlreadyOwned: "You already own this.",
  ItemNotOwned: "You don't own this item yet.",
  StreakTooShort: "You need a longer streak for this one.",
  NotUnlockedYet: "Your pet hasn't unlocked this yet. Keep focusing.",
  NotClaimable: "This one can't be claimed.",
  UnknownItem: "This item isn't in the shop yet.",
  PetIsAlive: "Your pet is alive and doesn't need reviving.",
  NoStreakToRepair: "The time to repair this streak has run out.",
  KeyNotActive: "This device needs your approval again.",
  Expired: "That took too long. Please try again.",
  InvalidSignature: "That couldn't be confirmed. Please try again.",
};

const errorAbi = [...focusPetAbi, ...focusForwarderAbi].filter((x) => x.type === "error");

/** The name of a contract error in revert data, or null. */
export function contractErrorName(data: Hex): string | null {
  try {
    return decodeErrorResult({ abi: errorAbi, data }).errorName;
  } catch {
    return null;
  }
}

/** Revert data anywhere inside a viem error. */
export function revertData(error: unknown): Hex | null {
  let found: Hex | null = null;
  const look = (e: unknown): boolean => {
    if (e instanceof ContractFunctionRevertedError && e.raw) found = e.raw;
    const data = (e as { data?: unknown } | null)?.data;
    const hex = typeof data === "object" && data !== null ? (data as { data?: unknown }).data : data;
    if (!found && isHex(hex) && hex.length >= 10) found = hex;
    return found !== null;
  };
  if (error instanceof BaseError) error.walk(look);
  else look(error);
  return found;
}

export function contractError(name: string): PlayerError {
  return new PlayerError("rejected", CONTRACT_MESSAGES[name] ?? "That didn't go through. Please try again.", name);
}

function walk(error: unknown): { codes: Set<number>; text: string } {
  const codes = new Set<number>();
  const texts: string[] = [];
  let e = error as { code?: unknown; message?: unknown; cause?: unknown } | null | undefined;
  for (let depth = 0; e && depth < 8; depth++) {
    if (typeof e.code === "number") codes.add(e.code);
    if (typeof e.message === "string") texts.push(e.message);
    else if (typeof e === "string") texts.push(e);
    e = e.cause as typeof e;
  }
  return { codes, text: texts.join("\n") };
}

/** 4001 is the standard "user said no"; MiniPay uses -32604. */
const CANCEL_CODES = [4001, -32604, 5000];

/** MiniPay turns down a request that doesn't come from a tap, or a contract function it doesn't know. */
export const NEEDS_TAP = "NEEDS_TAP";

export function toPlayerError(error: unknown): PlayerError {
  if (error instanceof PlayerError) return error;
  console.error("[FocusPet]", error);

  const { codes, text } = walk(error);
  if (/permission denied/i.test(text)) return new PlayerError("rejected", "Your wallet didn't allow this. Nothing was charged.", NEEDS_TAP);
  if (/allowance/i.test(text)) return new PlayerError("busy", "The payment you allowed hasn't arrived yet. Try again in a few seconds. Nothing was charged.");
  if (CANCEL_CODES.some((c) => codes.has(c)) || /user (rejected|denied|cancell?ed)|rejected by user|request rejected/i.test(text)) {
    return new PlayerError("cancelled", "Cancelled. Nothing was changed.");
  }
  const data = revertData(error);
  const name = data && contractErrorName(data);
  if (name) return contractError(name);
  if (/insufficient (funds|balance)|exceeds (the )?balance|transfer amount exceeds/i.test(text)) {
    return new PlayerError("funds", "Your balance is too low for this or its small network fee. Top up a little and try again.");
  }
  if (/failed to fetch|network ?error|load failed|timed? ?out|timeout|offline|socket|http request failed/i.test(text)) {
    return new PlayerError("network", "The connection dropped. Check your internet and try again.");
  }
  return new PlayerError("unknown", "Something went wrong. Please try again.");
}
