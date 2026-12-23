// What an item costs and whether this player can have it.
import { isEarned, isBuiltIn, isOutfit, type Needs, type Outfit, type ShopItem } from "@/config/items";
import { formatDuration } from "@/lib/format";
import type { Currency } from "./actions";
import type { Slot } from "./look";
import { healthNow, type Pet } from "./pet";
import { stageFor } from "./stages";

/** An item as the contract knows it. */
export interface Listing {
  gPrice: bigint;
  usdtPrice: bigint;
  maxSupply: number;
  sold: number;
  endsAt: number;
  needsStreak: number;
  needsXp: bigint;
  needsFocus: number;
}

export interface Discount {
  bps: bigint;
  endsAt: number;
}

export interface Shop {
  /** By item id. */
  listings: Partial<Record<string, Listing>>;
  discount: Discount | null;
  closed: boolean;
}

export interface Price {
  /** What the player pays. */
  amount: bigint;
  /** The normal price, when there is a discount. */
  before: bigint | null;
}

/** Items the contract doesn't have yet are left out of the app. */
export const isListed = (item: ShopItem, shop: Shop) => isBuiltIn(item) || shop.listings[item.id] !== undefined;

/** Discounts only apply to USDT, as in the contract. */
export function priceOf(item: ShopItem, shop: Shop | undefined, currency: Currency, now: number): Price {
  const listing = shop?.listings[item.id];
  if (currency === "G$") return { amount: listing?.gPrice ?? item.price.gd, before: null };
  const full = listing?.usdtPrice ?? item.price.usdt;
  const discount = shop?.discount;
  if (!discount || full === 0n || now >= discount.endsAt) return { amount: full, before: null };
  return { amount: full - (full * discount.bps) / 10_000n, before: full };
}

/** How many are left of a limited item, or null when there is no limit. */
export function stockLeft(item: ShopItem, shop: Shop | undefined): number | null {
  const listing = shop?.listings[item.id];
  const limit = listing?.maxSupply ?? item.supply;
  return limit ? Math.max(0, limit - (listing?.sold ?? 0)) : null;
}

const needsOf = (item: ShopItem, shop: Shop | undefined): Needs => {
  const listing = shop?.listings[item.id];
  return listing ? { streak: listing.needsStreak, xp: Number(listing.needsXp), focus: listing.needsFocus } : item.needs;
};

export interface Unlock {
  /** "Reach level 5", "Focus for 10h in total" or "Keep a 7-day streak". */
  label: string;
  /** A few characters, for a small tag. */
  short: string;
  /** 0 to 1. */
  progress: number;
  done: boolean;
}

/** What it takes to get an item, and how far this pet has come. Null when nothing is needed. */
export function unlockOf(item: ShopItem, shop: Shop | undefined, pet: Pet | null): Unlock | null {
  const { streak, xp, focus } = needsOf(item, shop);
  const at = (have: number, need: number) => Math.min(1, have / need);
  let unlock: Omit<Unlock, "done"> | null = null;
  if (xp) {
    const { level } = stageFor(xp);
    unlock = { label: `Reach level ${level}`, short: `Level ${level}`, progress: at(pet?.xp ?? 0, xp) };
  } else if (focus) {
    unlock = { label: `Focus for ${formatDuration(focus)} in total`, short: `${formatDuration(focus)} focus`, progress: at(pet?.totalFocusTime ?? 0, focus) };
  } else if (streak) {
    unlock = { label: `Reach a ${streak}-day streak`, short: `${streak}-day streak`, progress: at(pet?.bestStreak ?? 0, streak) };
  }
  return unlock && { ...unlock, done: unlock.progress >= 1 };
}

// ── The wardrobe ──────────────────────────────────────────────────────────────

export interface Wardrobe {
  owned: ReadonlySet<string>;
  /** What the pet wears, one item for each slot. */
  look: Look;
}

export type Look = Partial<Record<Slot, Outfit>>;

export type ItemState =
  | { kind: "buy" }
  | { kind: "claim" }
  | { kind: "owned" }
  /** Can't be had right now, and why in a few words. */
  | { kind: "no"; reason: string }
  | { kind: "locked"; unlock: Unlock };

/** What this player can do with an item right now. */
export function stateOf(item: ShopItem, shop: Shop | undefined, wardrobe: Wardrobe | undefined, pet: Pet | null, now: number): ItemState {
  const no = (reason: string): ItemState => ({ kind: "no", reason });
  if (wardrobe?.owned.has(item.id)) return { kind: "owned" };
  const listing = shop?.listings[item.id];
  if (listing && listing.endsAt > 0 && now > listing.endsAt) return no("Ended");
  if (stockLeft(item, shop) === 0) return no("Sold out");
  if (!pet) return no("Hatch first");
  const unlock = unlockOf(item, shop, pet);
  if (unlock && !unlock.done) return { kind: "locked", unlock };
  const health = healthNow(pet, now);
  if ((item.id === "FOOD" || item.id === "SUPER_FOOD") && health >= 100) return no("Health is full");
  if (item.id === "REVIVE" && health > 0) return no("Not needed");
  if (isOutfit(item) && isEarned(item)) return { kind: "claim" };
  return shop?.closed ? no("Shop closed") : { kind: "buy" };
}
