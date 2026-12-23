// What a player has done day by day, as /api/players/[address] returns it.
import type { PastSeason } from "./pet";

export interface DayTotal {
  /** The start of the day in UTC, in Unix seconds. */
  start: number;
  seconds: number;
  xp: number;
  sessions: number;
}

export interface History {
  /** Oldest first. Days without a session are left out. */
  days: DayTotal[];
  /** Every session ever finished. */
  sessions: number;
  /** How earlier seasons ended, latest first. */
  seasons: PastSeason[];
}

const DAY = 24 * 60 * 60;
export const dayStart = (now: number) => Math.floor(now / DAY) * DAY;

/** The last `count` days up to today, with zeros where nothing happened. */
export function lastDays(history: History, count: number, now: number): DayTotal[] {
  const known = new Map(history.days.map((day) => [day.start, day]));
  return Array.from({ length: count }, (_, i) => {
    const start = dayStart(now) - (count - 1 - i) * DAY;
    return known.get(start) ?? { start, seconds: 0, xp: 0, sessions: 0 };
  });
}
