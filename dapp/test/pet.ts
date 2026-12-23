import type { Pet } from "@/lib/game/pet";

export const DAY = 86_400;
/** Wednesday 14 October 2026, noon UTC. */
export const NOON = Date.UTC(2026, 9, 14, 12) / 1000;

export const pet = (over: Partial<Pet> = {}): Pet => ({
  xp: 0, health: 100, lastInteraction: NOON, birthTime: NOON - 100 * DAY, username: "", petName: "Rex",
  streak: 1, lastDailySession: NOON, boostEndTime: 0, shieldCount: 0, totalFocusTime: 0, bestStreak: 1, calmUntil: 0, ...over,
});
