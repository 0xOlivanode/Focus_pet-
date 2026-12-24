// A player's pet as the contract stores it, and what that means right now. The
// contract only updates a pet when its player does something, so the app works
// out what has changed since, with the contract's own rules (FocusPet.sol).

const DAY = 24 * 60 * 60;
export const DECAY_PER_DAY = 10;
/** The most missed days in a row a shield can cover. */
const MAX_GAP = 7;

export interface Pet {
  xp: number;
  /** As of `lastInteraction`. Use `healthNow` for the current value. */
  health: number;
  lastInteraction: number;
  birthTime: number;
  username: string;
  petName: string;
  /** As of `lastDailySession`. Use `streakNow` for the current value. */
  streak: number;
  lastDailySession: number;
  boostEndTime: number;
  shieldCount: number;
  totalFocusTime: number;
  /** The longest streak this season. */
  bestStreak: number;
  /** Health doesn't drop before this moment. */
  calmUntil: number;
}

/** What a pet had when the last season ended. */
export interface PastSeason {
  xp: number;
  focusTime: number;
  bestStreak: number;
}

/** What the contract's `pets(address)` returns. */
export type PetTuple = readonly [
  xp: bigint, health: bigint, lastInteraction: bigint, birthTime: bigint, username: string, petName: string,
  streak: bigint, lastDailySession: bigint, boostEndTime: bigint, shieldCount: bigint, activeCosmetic: string,
  totalDonated: bigint, totalFocusTime: bigint,
];

/** Null when the player hasn't hatched a pet yet. */
export function toPet(t: PetTuple, bestStreak = Number(t[6]), calmUntil = 0): Pet | null {
  if (t[3] === 0n) return null;
  return {
    xp: Number(t[0]), health: Number(t[1]), lastInteraction: Number(t[2]), birthTime: Number(t[3]),
    username: t[4], petName: t[5], streak: Number(t[6]), lastDailySession: Number(t[7]),
    boostEndTime: Number(t[8]), shieldCount: Number(t[9]), totalFocusTime: Number(t[12]),
    bestStreak, calmUntil,
  };
}

/**
 * A new season sends every pet back to the start. The contract does it at the
 * player's next action; until then this shows the pet as it will be.
 */
export function joinSeason(pet: Pet, seasonStart: number, now: number): { pet: Pet; past: PastSeason | null } {
  if (pet.birthTime >= seasonStart) return { pet, past: null };
  return {
    pet: { ...pet, xp: 0, health: 100, lastInteraction: now, streak: 0, lastDailySession: 0, totalFocusTime: 0, bestStreak: 0 },
    past: { xp: pet.xp, focusTime: pet.totalFocusTime, bestStreak: pet.bestStreak },
  };
}

/** When the rebuilt app went live: 23 December 2026, 22:45 UTC. */
const RELAUNCH = Date.UTC(2026, 11, 23, 22, 45, 53) / 1000;
export const isFromBeforeRelaunch = (pet: Pet) => pet.birthTime < RELAUNCH;

const DEFAULT_PET_NAMES = ["", "Unnamed Egg", "Unnamed Pet"];
export const hasOwnName = (pet: Pet) => !DEFAULT_PET_NAMES.includes(pet.petName);
export const petLabel = (pet: Pet) => (hasOwnName(pet) ? pet.petName : "Your pet");

export function healthNow(pet: Pet, now: number): number {
  const from = Math.max(pet.lastInteraction, Math.min(pet.calmUntil, now));
  const days = Math.max(0, Math.floor((now - from) / DAY));
  return Math.max(0, pet.health - days * DECAY_PER_DAY);
}

/** Whole UTC days without a session, not counting today. */
function missedDays(pet: Pet, now: number): number {
  return Math.max(0, Math.floor(now / DAY) - Math.floor(pet.lastDailySession / DAY) - 1);
}

/** The streak the next session will build on. */
export function streakNow(pet: Pet, now: number): number {
  const missed = missedDays(pet, now);
  if (missed === 0 || (pet.shieldCount > 0 && missed <= MAX_GAP)) return pet.streak;
  return 0;
}

export const focusedToday = (pet: Pet, now: number) =>
  pet.totalFocusTime > 0 && Math.floor(now / DAY) === Math.floor(pet.lastDailySession / DAY);

/** Extra XP in percent: 5 for each day after the first, up to 20. */
export const streakBonus = (streak: number) => Math.min(20, Math.max(0, streak - 1) * 5);

export const isCalm = (pet: Pet, now: number) => pet.calmUntil > now;
export const hasBoost = (pet: Pet, now: number) => pet.boostEndTime > now;

export type Weather = "sunny" | "clear" | "cloudy" | "windy" | "rainy" | "stormy" | "snowy" | "ashen";

/** At or below this a pet looks worn out and asks for food. */
export const LOW_HEALTH = 30;

export type Mood = "awake" | "tired" | "asleep" | "frozen";

/** How a pet looks. Ice can't save one that has already fallen. */
export function moodFor(health: number, frozen: boolean): Mood {
  if (health === 0) return "asleep";
  if (frozen) return "frozen";
  return health <= LOW_HEALTH ? "tired" : "awake";
}

/** The sky shows how the pet is doing: feed it or focus, and the weather clears. */
export function skyFor(health: number, frozen: boolean): Weather {
  if (health === 0) return "ashen"; // the storm has passed and it lost
  if (frozen) return "snowy";
  if (health < 20) return "stormy";
  if (health < 40) return "rainy";
  if (health < 60) return "windy";
  if (health < 80) return "cloudy";
  return "clear";
}

export function weatherFor(pet: Pet, now: number): Weather {
  const sky = skyFor(healthNow(pet, now), isCalm(pet, now));
  return sky === "clear" && focusedToday(pet, now) ? "sunny" : sky;
}

export function isNight(date: Date): boolean {
  const hour = date.getHours();
  return hour >= 20 || hour < 6;
}
