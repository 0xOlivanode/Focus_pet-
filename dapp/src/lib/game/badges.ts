// Badges are worked out from what a player has done, so nothing has to be saved
// for them on-chain and they are always free.
import type { History } from "./history";
import type { Pet } from "./pet";
import { STAGES, stageFor } from "./stages";

export interface PlayerRecord {
  pet: Pet;
  history: History | undefined;
  /** How many outfits they own. */
  outfits: number;
  /** Played before the relaunch. */
  original: boolean;
}

export interface Badge {
  id: string;
  name: string;
  /** What it takes. */
  how: string;
  image: string;
  /** Level badges show the pet on the medal. */
  portrait?: string;
  goal: number;
  /** How far the player is towards `goal`. */
  progress: (record: PlayerRecord) => number;
}

const HOUR = 3_600;
const DAY = 24 * HOUR;
const COMEBACK_DAYS = 14;

const hours = ({ pet }: PlayerRecord) => pet.totalFocusTime / HOUR;
const bestStreak = ({ pet }: PlayerRecord) => pet.bestStreak;
const longestDay = ({ history }: PlayerRecord) => Math.max(0, ...(history?.days.map((day) => day.seconds) ?? [])) / HOUR;
const outfits = (record: PlayerRecord) => record.outfits;

/** 1 when the player came back after two weeks away. */
function comeback({ history }: PlayerRecord): number {
  const days = history?.days ?? [];
  return days.some((day, i) => i > 0 && day.start - days[i - 1].start > COMEBACK_DAYS * DAY) ? 1 : 0;
}

const badge = (id: string, name: string, how: string, picture: string, goal: number, progress: Badge["progress"]): Badge =>
  ({ id, name, how, image: `/badges/${picture}.webp`, goal, progress });

const DONE: readonly Badge[] = [
  badge("first", "First Light", "Finish your first session", "footprint", 1, ({ pet }) => (pet.totalFocusTime >= 30 ? 1 : 0)),
  badge("streak-3", "Warmed Up", "Reach a 3-day streak", "flame", 3, bestStreak),
  badge("streak-7", "Locked In", "Reach a 7-day streak", "two-flames", 7, bestStreak),
  badge("streak-30", "Unbroken", "Reach a 30-day streak", "winged-flame", 30, bestStreak),
  badge("streak-100", "Reborn", "Reach a 100-day streak", "phoenix", 100, bestStreak),
  badge("hours-10", "Ten Down", "Focus for 10 hours in total", "stopwatch", 10, hours),
  badge("hours-100", "Hundred Club", "Focus for 100 hours in total", "mountain", 100, hours),
  badge("hours-500", "No Limits", "Focus for 500 hours in total", "infinity", 500, hours),
  badge("day-2", "Deep End", "Focus for 2 hours in one day", "hourglass", 2, longestDay),
  badge("day-5", "Lightning Day", "Focus for 5 hours in one day", "lightning", 5, longestDay),
  badge("sessions-50", "On Target", "Finish 50 sessions", "target", 50, ({ history }) => history?.sessions ?? 0),
  badge("comeback", "The Return", "Come back after two weeks away", "boomerang", 1, comeback),
  badge("outfit-1", "First Fit", "Get your first outfit", "sunglasses", 1, outfits),
  badge("outfit-5", "Collector", "Own 5 outfits", "chest", 5, outfits),
  badge("original", "Original", "Play before the 2026 relaunch", "diamond", 1, ({ original }) => (original ? 1 : 0)),
];

const LEVELS: readonly Badge[] = STAGES.slice(1).map((stage) => ({
  ...badge(`level-${stage.level}`, stage.name, `Reach level ${stage.level}`, "blank", stage.level, ({ pet }) => stageFor(pet.xp).level),
  portrait: stage.image,
}));

export const BADGES: readonly Badge[] = [...DONE, ...LEVELS];

export interface BadgeState {
  badge: Badge;
  earned: boolean;
  /** 0 to 1. */
  progress: number;
}

/** `kept` are badges earned before, which a new season doesn't take away. */
export function badgeStates(record: PlayerRecord, kept: ReadonlySet<string>): BadgeState[] {
  return BADGES.map((badge) => {
    const progress = Math.min(1, badge.progress(record) / badge.goal);
    const earned = progress >= 1 || kept.has(badge.id);
    return { badge, earned, progress: earned ? 1 : progress };
  });
}
