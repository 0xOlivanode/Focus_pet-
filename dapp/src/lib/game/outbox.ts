// Finished sessions that aren't in the contract yet. They are written here first
// and removed once saved, so a dropped connection or a closed app loses nothing.
import type { Address, Hash } from "viem";
import type { FocusTag } from "./focus-tags";
import { readJson, removeKey, writeJson } from "@/lib/storage";

export interface PendingSession {
  id: string;
  player: Address;
  seconds: number;
  /** When it was finished, in milliseconds. */
  finishedAt: number;
  /** What they said they were doing, if anything. */
  tag?: FocusTag;
  /** Set once a transaction is on its way, so it is never saved twice. */
  sent?: { hash: Hash; at: number };
}

export const OUTBOX_KEY = "focuspet.unsaved-sessions";
/** What the app stored before there could be more than one. */
const OLD_KEY = "pending-focus-session";
const KEEP_MS = 24 * 60 * 60 * 1000;

function isSession(x: unknown): x is PendingSession {
  const s = x as Partial<PendingSession> | null;
  return !!s && typeof s.id === "string" && typeof s.player === "string" && typeof s.seconds === "number" && typeof s.finishedAt === "number";
}

const isRecent = (s: PendingSession) => Date.now() - s.finishedAt < KEEP_MS;

/** Finished too long ago to be worth saving. */
export const isTooOld = (finishedAt: number) => Date.now() - finishedAt >= KEEP_MS;

const toSessions = (saved: unknown) => (Array.isArray(saved) ? saved.filter(isSession).filter(isRecent) : []);
const readAll = () => toSessions(readJson(OUTBOX_KEY));

/** One player's sessions, from what is saved under OUTBOX_KEY. */
export function unsavedSessions(player: Address, saved = readJson(OUTBOX_KEY)): PendingSession[] {
  return toSessions(saved).filter((s) => s.player.toLowerCase() === player.toLowerCase());
}

export function addUnsavedSession(player: Address, seconds: number, finishedAt = Date.now(), tag?: FocusTag): PendingSession {
  const session: PendingSession = { id: `${finishedAt}-${seconds}`, player, seconds, finishedAt, tag };
  writeJson(OUTBOX_KEY, [...readAll().filter((s) => s.id !== session.id), session]);
  return session;
}

export function markSessionSent(id: string, hash: Hash): void {
  writeJson(OUTBOX_KEY, readAll().map((s) => (s.id === id ? { ...s, sent: { hash, at: Date.now() } } : s)));
}

export function removeUnsavedSession(id: string): void {
  writeJson(OUTBOX_KEY, readAll().filter((s) => s.id !== id));
}

/** Move over a session the previous version of the app couldn't save. */
export function adoptOldSession(player: Address): void {
  const old = readJson(OLD_KEY) as { minutes?: unknown; timestamp?: unknown } | null;
  if (typeof old?.minutes === "number" && typeof old.timestamp === "number") {
    addUnsavedSession(player, Math.round(old.minutes * 60), old.timestamp);
  }
  removeKey(OLD_KEY);
}
