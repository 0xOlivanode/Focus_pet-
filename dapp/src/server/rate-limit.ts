import "server-only";
import { NextResponse } from "next/server";

// A sliding window kept in memory. Each server instance counts for itself, so
// this slows floods and accidents down; it is not a hard limit. Anything that
// spends money has its own limits in the database (see server/gas/store.ts).

const windows = new Map<string, number[]>();
const MAX_KEYS = 10_000;

export function rateLimit(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const hits = (windows.get(key) ?? []).filter((t) => now - t < windowMs);
  if (hits.length >= max) return false;
  hits.push(now);
  // Re-inserting keeps the busiest keys at the end, so the oldest go first.
  windows.delete(key);
  windows.set(key, hits);
  if (windows.size > MAX_KEYS) windows.delete(windows.keys().next().value!);
  return true;
}

export function rateLimitResponse(): NextResponse {
  return NextResponse.json(
    { error: "Too many requests. Please try again later." },
    { status: 429, headers: { "Retry-After": "3600" } },
  );
}
