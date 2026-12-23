// What a player says they are focusing on. Their own totals stay on their device.
// The server only learns "someone studied for 25 minutes", never who.
import type { Hash } from "viem";
import { readJson, writeJson } from "@/lib/storage";

export const FOCUS_TAGS = [
  { id: "study", label: "Study" },
  { id: "work", label: "Work" },
  { id: "code", label: "Code" },
  { id: "read", label: "Read" },
  { id: "create", label: "Create" },
  { id: "faith", label: "Faith" },
  { id: "other", label: "Other" },
] as const;

export type FocusTag = (typeof FOCUS_TAGS)[number]["id"];
export const isFocusTag = (x: unknown): x is FocusTag => FOCUS_TAGS.some((tag) => tag.id === x);
export const tagLabel = (id: FocusTag) => FOCUS_TAGS.find((tag) => tag.id === id)!.label;

const CHOICE_KEY = "focuspet.focus-tag";
const TOTALS_KEY = "focuspet.focus-totals";

export type FocusTotals = Partial<Record<FocusTag, number>>;

/** For useStored. */
export const FOCUS_KEYS = { choice: CHOICE_KEY, totals: TOTALS_KEY } as const;

export const toTag = (saved: unknown): FocusTag | null => (isFocusTag(saved) ? saved : null);


export const rememberTag = (tag: FocusTag | null) => { writeJson(CHOICE_KEY, tag); };

/** Seconds per tag, on this device. */
export function toTotals(saved: unknown): FocusTotals {
  const totals = (saved ?? {}) as Record<string, unknown>;
  return Object.fromEntries(FOCUS_TAGS.flatMap(({ id }) => (typeof totals[id] === "number" ? [[id, totals[id]]] : [])));
}

/** Count a saved session. Best effort: nothing depends on it. */
export function countFocus(tag: FocusTag, seconds: number, hash: Hash): void {
  const totals = toTotals(readJson(TOTALS_KEY));
  writeJson(TOTALS_KEY, { ...totals, [tag]: (totals[tag] ?? 0) + seconds });
  fetch("/api/focus-tags", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tag, hash }),
    keepalive: true,
  }).catch(() => {});
}
