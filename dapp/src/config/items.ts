// Everything in the shop and the wardrobe. The contract decides what an item
// costs and what unlocks it; the values here are shown until it answers, and must
// match contracts/scripts/items.json (a test checks that they do).
import type { Fit, Slot } from "@/lib/game/look";
import { STAGES } from "@/lib/game/stages";

export type ItemKind = "care" | "boost" | "outfit";

/** What an item does, for the ones the contract didn't start with. */
export interface Power {
  /** 2x XP for this long. */
  boostHours?: number;
  /** Health doesn't drop for this long. */
  calmDays?: number;
  shields?: number;
  /** Spirits only: extra XP while it is at the pet's side. */
  xpPercent?: number;
}

/** What a pet must have done before it can have an item. 0 = nothing. */
export interface Needs {
  streak: number;
  xp: number;
  /** Seconds. */
  focus: number;
}

export interface ShopItem {
  /** The item's id in the contract. */
  id: string;
  name: string;
  /** What it does, in a few words. */
  tag: string;
  description: string;
  kind: ItemKind;
  /** Null for auras, which are drawn by the app. */
  image: string | null;
  /** 0 in both currencies: earned, not sold. */
  price: { gd: bigint; usdt: bigint };
  needs: Needs;
  /** How many will ever exist. 0 = no limit. */
  supply: number;
  power?: Power;
}

export interface Outfit extends ShopItem {
  kind: "outfit";
  slot: Slot;
  /** Headwear, eyewear and spirits. */
  fit?: Fit;
}

const gd = (whole: number) => BigInt(whole) * 10n ** 18n;
const usdt = (dollars: number) => BigInt(Math.round(dollars * 1e6));
const FREE_FOR_ALL: Needs = { streak: 0, xp: 0, focus: 0 };

// ── Care and boosts ───────────────────────────────────────────────────────────

const consumable = (item: Omit<ShopItem, "price" | "needs" | "supply">, gdPrice: number, usdtPrice: number): ShopItem => ({
  ...item, price: { gd: gd(gdPrice), usdt: usdt(usdtPrice) }, needs: FREE_FOR_ALL, supply: 0,
});

export const CARE: readonly ShopItem[] = [
  consumable({ id: "FOOD", name: "Ruby Apple", tag: "+20 health", description: "Brings back 20 health.", kind: "care", image: "/items/ruby-apple.webp" }, 10, 0.1),
  consumable({ id: "SUPER_FOOD", name: "Golden Apple", tag: "Full health", description: "Fills your pet's health all the way up.", kind: "care", image: "/items/golden-apple.webp" }, 30, 0.25),
  consumable({ id: "ENERGY_DRINK", name: "Overdrive", tag: "2x XP for 24 hours", description: "Every session earns double XP for the next 24 hours.", kind: "boost", image: "/items/overdrive.webp" }, 25, 0.2),
  consumable({ id: "SHIELD", name: "Streak Shield", tag: "Saves your streak", description: "Used by itself when you miss days, so your streak survives.", kind: "boost", image: "/items/shield.webp" }, 100, 0.5),
  consumable({ id: "v2_pw_week", name: "Fusion Core", tag: "2x XP for 7 days", description: "A whole week of double XP. Made for exam season.", kind: "boost", image: "/items/fusion-core.webp", power: { boostHours: 168 } }, 120, 1),
  consumable({ id: "v2_pw_trio", name: "Shield Trio", tag: "3 streak shields", description: "Three shields, ready before you need them.", kind: "boost", image: "/items/shield-trio.webp", power: { shields: 3 } }, 250, 1.25),
  consumable({ id: "v2_pw_cryo", name: "Cryo Pod", tag: "Health frozen for 7 days", description: "Your pet's health doesn't drop for a week. Doesn't cover your streak.", kind: "boost", image: "/items/cryo-pod.webp", power: { calmDays: 7 } }, 60, 0.4),
  consumable({ id: "v2_pw_away", name: "Time Out", tag: "A week off, nothing lost", description: "Freezes health for 7 days and adds a shield for your streak.", kind: "boost", image: "/items/time-out.webp", power: { calmDays: 7, shields: 1 } }, 130, 0.75),
  consumable({ id: "v2_pw_exam", name: "Exam Kit", tag: "2x XP, frozen health, 1 shield", description: "Three days of double XP and frozen health, plus a shield.", kind: "boost", image: "/items/crate.webp", power: { boostHours: 72, calmDays: 3, shields: 1 } }, 160, 1),
];

/** Offered on the home page when they apply, not in the shop. */
export const REVIVE = consumable({ id: "REVIVE", name: "Revive Elixir", tag: "Back to 50 health", description: "Wakes your pet with 50 health. XP and streak stay as they are.", kind: "care", image: "/items/elixir.webp" }, 50, 0.25);
export const STREAK_REPAIR = consumable({ id: "STREAK_REPAIR", name: "Streak Repair", tag: "Streak restored", description: "Brings back the streak you just lost, plus the days since.", kind: "boost", image: "/items/streak-repair.webp" }, 150, 0.75);

// ── Outfits ───────────────────────────────────────────────────────────────────

export const SLOT_NAMES: Record<Slot, string> = { head: "Headwear", eyes: "Eyewear", spirit: "Spirit", aura: "Aura", scene: "World" };

interface Terms { xpPercent?: number; gd?: number; usdt?: number; streak?: number; hours?: number; level?: number; supply?: number }

function outfit(slot: Slot, id: string, name: string, picture: string | null, description: string, terms: Terms, fit?: Fit): Outfit {
  return {
    id, name, description, slot, fit, kind: "outfit", tag: SLOT_NAMES[slot],
    image: picture && (slot === "scene" ? `/scenes/${picture}.webp` : `/items/${picture}.webp`),
    price: { gd: gd(terms.gd ?? 0), usdt: usdt(terms.usdt ?? 0) },
    needs: { streak: terms.streak ?? 0, xp: terms.level ? STAGES[terms.level - 1].from : 0, focus: (terms.hours ?? 0) * 3600 },
    supply: terms.supply ?? 0,
    power: terms.xpPercent ? { xpPercent: terms.xpPercent } : undefined,
  };
}

export const OUTFITS: readonly Outfit[] = [
  outfit("head", "v2_snapback", "Cobalt Snapback", "snapback", "Three days in a row earns you the cap.", { streak: 3 }, { width: 1.2, drop: 0.3 }),
  outfit("head", "v2_beanie", "Dockside Beanie", "beanie", "Yours after your first full hour of focus.", { hours: 1 }, { width: 1.16, drop: 0.36 }),
  outfit("head", "v2_bucket", "Oil Slick Bucket", "bucket", "Black until the light hits it.", { gd: 120, usdt: 0.9 }, { width: 1.36, drop: 0.34 }),
  outfit("head", "v2_headphones", "Violet Studios", "headphones", "Volume up. World off.", { gd: 150, usdt: 1.25 }, { width: 1.72, drop: 0.92 }),
  outfit("head", "v2_hood", "Rune Hood", "hood", "Old symbols, quiet steps.", { gd: 200, usdt: 1.5, level: 3 }, { width: 1.62, drop: 1.12 }),
  outfit("head", "v2_halo", "White Halo", "halo", "Seven days straight. It just appears.", { streak: 7 }, { width: 1.05, drop: -0.12 }),
  outfit("head", "v2_laurel", "Emerald Laurel", "laurel", "Thirty days without a miss. Take a bow.", { streak: 30 }, { width: 1.3, drop: 0.3 }),
  outfit("head", "crown", "Royal Crown", "crown", "The classic. Everybody knows what it means.", { gd: 500, usdt: 5 }, { width: 0.98, drop: 0.17 }),
  outfit("head", "v2_crystal", "Crystal Crown", "crystal", "Cut from pure concentration.", { gd: 300, usdt: 2.25, level: 4 }, { width: 1, drop: 0.2 }),
  outfit("head", "v2_kabuto", "Crimson Kabuto", "kabuto", "For the ones who never leave the fight early.", { gd: 450, usdt: 3.5, level: 5 }, { width: 1.5, drop: 0.50 }),
  outfit("head", "v2_thunder", "Thunder Horns", "thunder", "Loud, green and a little dangerous.", { gd: 600, usdt: 4.5, level: 6 }, { width: 1.2, drop: 0.24 }),
  outfit("head", "v2_blue_flame", "Blue Inferno", "blue-flame", "The hottest thing you can wear. Only 500 were lit.", { gd: 800, usdt: 6, level: 5, supply: 500 }, { width: 1.15, drop: 0.2 }),
  outfit("head", "v2_black_hole", "Event Horizon", "black-hole", "Swallows every distraction. Only 100 exist.", { gd: 1500, usdt: 12, level: 6, supply: 100 }, { width: 1.15, drop: 0.2 }),
  outfit("head", "v2_titan", "Titan Helm", "titan-helm", "Earned one plate at a time. It was never for sale.", { level: 7 }, { width: 1.3, drop: 0.42 }),

  outfit("eyes", "sunglasses", "Sunset Shades", "sunglasses", "For after the work is done.", { gd: 50, usdt: 0.5 }, { width: 1.14, drop: 0.02 }),
  outfit("eyes", "v2_aviators", "Teal Aviators", "aviators", "Rose gold frames. Clear skies.", { gd: 80, usdt: 0.6 }, { width: 1.16, drop: 0.04 }),
  outfit("eyes", "v2_shards", "Ruby Shards", "shards", "Cut sharp enough to end a conversation.", { gd: 100, usdt: 0.75 }, { width: 1.2, drop: 0.03 }),
  outfit("eyes", "v2_pixel", "Pixel Shades", "pixel-shades", "Deal with it.", { gd: 100, usdt: 0.75 }, { width: 1.16, drop: 0.04 }),
  outfit("eyes", "v2_acid", "Acid Line", "acid-visor", "One green line. No blind spots.", { gd: 150, usdt: 1.25, level: 2 }, { width: 1.2, drop: 0 }),
  outfit("eyes", "v2_visor", "Holo Visor", "visor", "Sees the finish line first.", { gd: 200, usdt: 1.5, level: 4 }, { width: 1.16, drop: 0.02 }),
  outfit("eyes", "v2_molten", "Molten Gaze", "molten-visor", "Poured at the top of the climb. Money can't buy it.", { level: 9 }, { width: 1.2, drop: 0.02 }),

  outfit("spirit", "v2_drone", "Orbit", "drone", "A machine that woke up one night and picked a side. Yours.", { xpPercent: 3, gd: 200, usdt: 1.5 }, { width: 0.92, drop: 0.3 }),
  outfit("spirit", "v2_spirit_fox", "Kitsune", "spirit-fox", "Only shows itself to someone who has focused for ten hours.", { xpPercent: 4, hours: 10 }, { width: 1, drop: 0 }),
  outfit("spirit", "v2_owl", "Archimedes", "owl", "Brass, teal and wide awake at 2am. It has read everything.", { xpPercent: 4, gd: 300, usdt: 2.5, level: 4 }, { width: 0.9, drop: 0 }),
  outfit("spirit", "v2_panther", "Onyx", "panther", "Sits still. Misses nothing. Leaves when you lose interest.", { xpPercent: 5, gd: 400, usdt: 3, level: 6 }, { width: 0.86, drop: 0 }),
  outfit("spirit", "v2_manta", "Star Manta", "manta", "A piece of the night sky that decided to follow you.", { xpPercent: 7, gd: 1000, usdt: 8, level: 6 }, { width: 1.25, drop: 0.34 }),
  outfit("spirit", "v2_phoenix", "Phoenix", "phoenix", "Burned a hundred times, came back a hundred and one.", { xpPercent: 8, streak: 100 }, { width: 1.08, drop: 0.16 }),
  outfit("spirit", "v2_dragon", "Jade Dragon", "dragon", "The oldest spirit there is. It counts in hundreds of hours.", { xpPercent: 10, hours: 100 }, { width: 0.95, drop: 0 }),

  outfit("aura", "v2_aura_ember", "Ember", null, "A slow burn that never goes out.", { gd: 100, usdt: 0.75 }),
  outfit("aura", "v2_aura_frost", "Frost", null, "Cold air. Clear head.", { gd: 100, usdt: 0.75 }),
  outfit("aura", "v2_aura_spectrum", "Spectrum", null, "Two weeks straight looks like this.", { streak: 14 }),
  outfit("aura", "v2_aura_solar", "Solar Flare", null, "Your own small sun.", { gd: 500, usdt: 4, level: 5 }),
  outfit("aura", "v2_aura_void", "The Void", null, "Dark matter, in orbit around you.", { gd: 1000, usdt: 8, level: 6 }),
  outfit("aura", "v2_aura_supernova", "Supernova", null, "What a star does when it stops holding back. Earned, never sold.", { level: 8 }),

  outfit("scene", "v2_scene_loft", "Rainy Loft", "loft", "Lamp on, rain outside, nowhere to be.", { gd: 100, usdt: 0.75 }),
  outfit("scene", "v2_scene_reef", "Midnight Reef", "reef", "Deep, quiet and full of colour.", { gd: 200, usdt: 1.5 }),
  outfit("scene", "v2_scene_rooftop", "Neon Rooftop", "rooftop", "The whole city below, still awake.", { gd: 200, usdt: 1.5 }),
  outfit("scene", "v2_scene_arcade", "Arcade Night", "arcade", "One more round. Of focus.", { gd: 250, usdt: 2 }),
  outfit("scene", "v2_scene_aurora", "Aurora Lake", "aurora", "Ice, silence and moving light.", { gd: 250, usdt: 2, level: 3 }),
  outfit("scene", "v2_scene_forge", "Molten Forge", "forge", "Where cores are made.", { gd: 400, usdt: 3, level: 5 }),
  outfit("scene", "v2_scene_cosmos", "The Cosmos", "cosmos", "Home of the Eternals. It can't be bought.", { level: 10 }),
];

/** The story of the spirits, told where players meet them. */
export const SPIRIT_LORE =
  "Every core gives off light. Hold your focus long enough and something in the dark notices. Spirits are old, quiet and picky. They bond with one pet at a time, and lend it a little of their strength.";

export const ALL_ITEMS: readonly ShopItem[] = [...CARE, REVIVE, STREAK_REPAIR, ...OUTFITS];
/** In the contract from the start. The others must be added to it first. */
export const isBuiltIn = (item: ShopItem) => !item.id.startsWith("v2_");
export const isOutfit = (item: ShopItem): item is Outfit => item.kind === "outfit";
export const itemById = (id: string | undefined) => ALL_ITEMS.find((item) => item.id === id);
export const isEarned = (item: ShopItem) => item.price.gd === 0n && item.price.usdt === 0n;
/** The free items a pet can claim after growing from one XP total to another. */
export const prizesBetween = (before: number, after: number) => OUTFITS.filter((item) => isEarned(item) && item.needs.xp > before && item.needs.xp <= after);
