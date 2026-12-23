// The leaderboard, as /api/leaderboard returns it.

export type Period = "week" | "season";
export const isPeriod = (x: unknown): x is Period => x === "week" || x === "season";

export interface Rank {
  address: string;
  username: string;
  petName: string;
  /** Earned in this period. */
  xp: number;
  /** Focused in this period. */
  seconds: number;
  /** All of this season's XP, for the pet's level. */
  totalXp: number;
}

export interface Leaderboard {
  season: number;
  /** The best 100, highest first. */
  ranks: Rank[];
}

const WEEK = 7 * 24 * 60 * 60;
/** 1 January 1970 was a Thursday. */
const TO_MONDAY = 3 * 24 * 60 * 60;

/** The start of the week, Monday in UTC. The same sum as in the subgraph. */
export const weekStart = (now: number) => Math.floor((now + TO_MONDAY) / WEEK) * WEEK - TO_MONDAY;
export const weekEnd = (now: number) => weekStart(now) + WEEK;
