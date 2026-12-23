import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import listed from "../../contracts/scripts/items.json";
import { ALL_ITEMS, isBuiltIn, isOutfit, itemById, OUTFITS, prizesBetween } from "@/config/items";
import { STAGES } from "@/lib/game/stages";

interface Listed { id: string; gd: number; usdt: number; streak?: number; hours?: number; level?: number; supply?: number; boostHours?: number; calmDays?: number; shields?: number; xpPercent?: number }
const onChain: Listed[] = listed;
const file = (path: string) => fileURLToPath(new URL(`../public${path}`, import.meta.url));

describe("items", () => {
  it("are the same in the app and in what gets added to the contract", () => {
    const inApp = ALL_ITEMS.filter((item) => !isBuiltIn(item)).map((item) => item.id).sort();
    expect(onChain.map((item) => item.id).sort()).toEqual(inApp);
  });

  it.each(onChain)("$id has the same price and rules in both", (item) => {
    const shown = itemById(item.id)!;
    expect(shown.price).toEqual({ gd: BigInt(item.gd) * 10n ** 18n, usdt: BigInt(Math.round(item.usdt * 1e6)) });
    expect(shown.needs).toEqual({ streak: item.streak ?? 0, xp: item.level ? STAGES[item.level - 1].from : 0, focus: (item.hours ?? 0) * 3_600 });
    expect(shown.power?.xpPercent ?? 0).toBe(item.xpPercent ?? 0);
    expect(shown.supply).toBe(item.supply ?? 0);
  });

  it("are sold for both currencies or for neither", () => {
    for (const { id, price } of ALL_ITEMS) expect(price.gd > 0n, id).toBe(price.usdt > 0n);
  });

  it("give every level after the egg something new", () => {
    for (const { level, from } of STAGES.slice(1)) expect(OUTFITS.some((item) => item.needs.xp === from), `level ${level}`).toBe(true);
  });

  it("are announced once, at the level that earns them", () => {
    const ids = (before: number, after: number) => prizesBetween(before, after).map((item) => item.id);
    const nova = STAGES[7].from;
    expect(ids(nova - 60, nova)).toEqual(["v2_aura_supernova"]);
    expect(ids(nova, nova + 60)).toEqual([]);
    expect(ids(STAGES[6].from - 1, STAGES[6].from)).toEqual(["v2_titan"]);
    expect(ids(STAGES[8].from - 1, STAGES[8].from)).toEqual(["v2_molten"]);
  });

  it("have unique ids and pictures that exist", () => {
    expect(new Set(ALL_ITEMS.map((item) => item.id)).size).toBe(ALL_ITEMS.length);
    for (const item of ALL_ITEMS) {
      if (item.image) expect(existsSync(file(item.image)), item.image).toBe(true);
      if (item.image && isOutfit(item) && item.slot === "scene") expect(existsSync(file(item.image.replace(".webp", "-small.webp"))), item.id).toBe(true);
    }
  });
});
