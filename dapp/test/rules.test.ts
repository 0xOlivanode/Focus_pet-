import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { itemById } from "@/config/items";
import { formatClock, formatDuration, formatMoney, formatMoneyShort } from "@/lib/format";
import { BADGES, badgeStates } from "@/lib/game/badges";
import { weekEnd, weekStart } from "@/lib/game/leaderboard";
import { portraitOf } from "@/lib/game/look";
import { healthNow, isFromBeforeRelaunch, joinSeason, streakBonus, streakNow, weatherFor } from "@/lib/game/pet";
import { priceOf, stateOf, stockLeft, type Listing, type Shop } from "@/lib/game/shop";
import { growthFor, STAGES, stageFor } from "@/lib/game/stages";
import { DAY, NOON, pet } from "./pet";

const listing = (over: Partial<Listing> = {}): Listing => ({ gPrice: 100n, usdtPrice: 1_000n, maxSupply: 0, sold: 0, endsAt: 0, needsStreak: 0, needsXp: 0n, needsFocus: 0, ...over });
const shop = (item?: Partial<Listing>, over: Partial<Shop> = {}): Shop => ({ listings: { v2_bucket: listing(item) }, discount: null, closed: false, ...over });
const bucket = itemById("v2_bucket")!;
const nothing = { owned: new Set<string>(), look: {} };

describe("weather", () => {
  it("gets worse as health drops, and clears when it is fed", () => {
    const at = (health: number) => weatherFor(pet({ health, totalFocusTime: 60 }), NOON);
    expect([100, 80, 79, 60, 59, 40, 39, 20, 19, 0].map(at)).toEqual(
      ["sunny", "sunny", "cloudy", "cloudy", "windy", "windy", "rainy", "rainy", "stormy", "ashen"],
    );
    expect(weatherFor(pet(), NOON + 3 * DAY)).toBe("cloudy"); // ten a day, all by itself
  });
  it("snows while health is frozen", () => {
    expect(weatherFor(pet({ health: 10, calmUntil: NOON + DAY }), NOON)).toBe("snowy");
    expect(weatherFor(pet({ health: 0, calmUntil: NOON + DAY }), NOON)).toBe("ashen"); // ice can't save one that already fell
  });
});

describe("levels", () => {
  it("begin exactly at their XP", () => {
    for (const stage of STAGES) {
      expect(stageFor(stage.from)).toBe(stage);
      if (stage.level > 1) expect(stageFor(stage.from - 1).level).toBe(stage.level - 1);
    }
  });
  it("count towards the next one, and stop at the last", () => {
    expect(growthFor(5_400)).toMatchObject({ percent: 50, xpToNext: 5_400 });
    expect(growthFor(9_999_999)).toMatchObject({ next: null, percent: 100, xpToNext: 0 });
  });
  it("each take longer than the one before, even with every bonus", () => {
    const gaps = STAGES.slice(1).map((stage, i) => stage.from - STAGES[i].from);
    gaps.slice(1).forEach((gap, i) => expect(gap).toBeGreaterThan(gaps[i]));
    const fastest = 1.3 * 2; // streak and spirit, then a boost
    expect(gaps[0] / fastest / 3_600).toBeGreaterThan(1);
  });
  it("have a face that covers the avatar", () => {
    for (const { level } of STAGES.slice(1)) {
      const { size, left, top } = portraitOf(level);
      expect(left).toBeLessThanOrEqual(0);
      expect(top).toBeLessThanOrEqual(0.1);
      expect(left + size).toBeGreaterThanOrEqual(1);
    }
  });
});

describe("a pet over time", () => {
  it("loses 10 health for each whole day away, never below 0", () => {
    expect(healthNow(pet(), NOON + DAY - 1)).toBe(100);
    expect(healthNow(pet(), NOON + 3 * DAY)).toBe(70);
    expect(healthNow(pet(), NOON + 90 * DAY)).toBe(0);
  });
  it("keeps its health while frozen", () => {
    const frozen = pet({ calmUntil: NOON + 7 * DAY });
    expect(healthNow(frozen, NOON + 7 * DAY)).toBe(100);
    expect(healthNow(frozen, NOON + 9 * DAY)).toBe(80);
  });
  it("keeps a streak through tomorrow, and longer with a shield", () => {
    expect(streakNow(pet({ streak: 9 }), NOON + DAY)).toBe(9);
    expect(streakNow(pet({ streak: 9 }), NOON + 2 * DAY)).toBe(0);
    expect(streakNow(pet({ streak: 9, shieldCount: 1 }), NOON + 2 * DAY)).toBe(9);
  });
  it("earns up to 20% more for a streak", () => {
    expect([0, 1, 2, 5, 100].map(streakBonus)).toEqual([0, 0, 5, 20, 20]);
  });
  it("starts over in a new season but remembers the last one", () => {
    const old = pet({ xp: 5_000, totalFocusTime: 4_000, bestStreak: 12, shieldCount: 2, username: "ada" });
    const { pet: fresh, past } = joinSeason(old, NOON, NOON);
    expect(fresh).toMatchObject({ xp: 0, streak: 0, totalFocusTime: 0, health: 100, shieldCount: 2, username: "ada", petName: "Rex" });
    expect(past).toEqual({ xp: 5_000, focusTime: 4_000, bestStreak: 12 });
    expect(joinSeason(pet({ birthTime: NOON }), NOON, NOON).past).toBeNull();
  });
});

describe("the shop", () => {
  it("takes discounts off dollars only, until they end", () => {
    const sale = shop({}, { discount: { bps: 3_000n, endsAt: NOON + 10 } });
    expect(priceOf(bucket, sale, "USDT", NOON)).toEqual({ amount: 700n, before: 1_000n });
    expect(priceOf(bucket, sale, "G$", NOON)).toEqual({ amount: 100n, before: null });
    expect(priceOf(bucket, sale, "USDT", NOON + 10)).toEqual({ amount: 1_000n, before: null });
  });
  it("says why something can't be had", () => {
    const state = (s: Shop, p: ReturnType<typeof pet> | null = pet()) => stateOf(bucket, s, nothing, p, NOON);
    expect(state(shop())).toEqual({ kind: "buy" });
    expect(state(shop({ maxSupply: 5, sold: 5 }))).toEqual({ kind: "no", reason: "Sold out" });
    expect(state(shop({ endsAt: NOON - 1 }))).toEqual({ kind: "no", reason: "Ended" });
    expect(state(shop({}, { closed: true }))).toEqual({ kind: "no", reason: "Shop closed" });
    expect(state(shop(), null)).toEqual({ kind: "no", reason: "Hatch first" });
    expect(state(shop({ needsXp: 324_000n }))).toMatchObject({ kind: "locked", unlock: { short: "Level 5" } });
    expect(state(shop({ needsXp: 324_000n }), pet({ xp: 324_000 }))).toEqual({ kind: "buy" });
    expect(stockLeft(bucket, shop({ maxSupply: 5, sold: 9 }))).toBe(0);
  });
  it("lets earned outfits be claimed even while it is closed", () => {
    const cap = itemById("v2_snapback")!;
    const closed = shop({}, { closed: true, listings: { v2_snapback: listing({ gPrice: 0n, usdtPrice: 0n, needsStreak: 3 }) } });
    expect(stateOf(cap, closed, nothing, pet({ bestStreak: 3 }), NOON)).toEqual({ kind: "claim" });
  });
});

describe("badges", () => {
  const record = { pet: pet({ totalFocusTime: 36_000, bestStreak: 7, xp: 10_800 }), history: undefined, outfits: 0, original: false };
  const earned = (kept: string[] = []) => badgeStates(record, new Set(kept)).filter((b) => b.earned).map((b) => b.badge.id);
  it("are earned from what a player did", () => {
    expect(earned()).toEqual(["first", "streak-3", "streak-7", "hours-10", "level-2"]);
  });
  it("include Original for everyone from before the relaunch, and nobody after", () => {
    const relaunch = Date.UTC(2026, 11, 23, 22, 45, 53) / 1000;
    expect(isFromBeforeRelaunch(pet({ birthTime: relaunch - 1 }))).toBe(true);
    expect(isFromBeforeRelaunch(pet({ birthTime: relaunch }))).toBe(false);
    expect(badgeStates({ ...record, original: true }, new Set()).find((b) => b.badge.id === "original")?.earned).toBe(true);
  });
  it("stay earned after a reset", () => expect(earned(["streak-100"])).toContain("streak-100"));
  it("have unique ids and pictures that exist", () => {
    expect(new Set(BADGES.map((b) => b.id)).size).toBe(BADGES.length);
    for (const { image } of BADGES) expect(existsSync(fileURLToPath(new URL(`../public${image}`, import.meta.url))), image).toBe(true);
  });
});

describe("weeks", () => {
  it("start on Monday at midnight UTC", () => {
    expect(new Date(weekStart(NOON) * 1000).toISOString()).toBe("2026-10-12T00:00:00.000Z");
    expect(weekStart(weekStart(NOON))).toBe(weekStart(NOON));
    expect(weekStart(weekStart(NOON) - 1)).toBe(weekStart(NOON) - 7 * DAY);
    expect(weekEnd(NOON)).toBe(weekStart(NOON) + 7 * DAY);
  });
});

describe("money and time", () => {
  it("never shows more than there is", () => {
    expect(formatMoney(999_999n, "USDT")).toBe("$0.99");
    expect(formatMoneyShort(1_380n * 10n ** 18n, "G$")).toBe("1,380 G$");
    expect(formatMoneyShort(12_499n * 10n ** 18n, "G$")).toBe("12.4K G$");
    expect(formatMoneyShort(1_999_999n * 10n ** 18n, "G$")).toBe("1.9M G$");
    expect(formatMoneyShort(3_000_000n, "USDT")).toBe("$3.00");
  });
  it("reads naturally", () => {
    expect([30, 1_500, 5_400, 43_200].map(formatDuration)).toEqual(["30 sec", "25 min", "1h 30m", "12h"]);
    expect([0, 1_499.2, 5_099].map(formatClock)).toEqual(["00:00", "25:00", "1:24:59"]);
  });
});
