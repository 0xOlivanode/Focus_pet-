"use client";

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ShoppingBag, Shirt } from "lucide-react";
import { Page } from "@/components/layout/Page";
import { PetFigure } from "@/components/pet/PetFigure";
import { PetScene } from "@/components/pet/PetScene";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatusCard } from "@/components/ui/StatusCard";
import { CARE, OUTFITS, SLOT_NAMES, SPIRIT_LORE, type Outfit, type ShopItem } from "@/config/items";
import { useNow } from "@/hooks/useNow";
import { usePet } from "@/hooks/usePet";
import { useShop, useWardrobe } from "@/hooks/useShop";
import { cn } from "@/lib/cn";
import { formatDuration } from "@/lib/format";
import { hasOldFunction } from "@/lib/game/actions";
import { SLOTS, type Slot } from "@/lib/game/look";
import { isListed, priceOf, stateOf, stockLeft, type ItemState } from "@/lib/game/shop";
import { EGG, stageFor } from "@/lib/game/stages";
import { oldFunctionsOnly } from "@/lib/wallets/types";
import { usePlayer } from "@/providers/session";
import { ItemCard } from "./ItemCard";
import { ItemSheet } from "./ItemSheet";

type Aisle = "power" | Slot;
const AISLES: readonly { id: Aisle; label: string }[] = [
  { id: "power", label: "Power-ups" },
  ...SLOTS.map((slot) => ({ id: slot, label: slot === "spirit" ? "Spirits" : slot === "aura" ? "Auras" : slot === "scene" ? "Worlds" : SLOT_NAMES[slot] })),
];
const isAisle = (x: string | null): x is Aisle => AISLES.some((aisle) => aisle.id === x);

/** What can be had now comes first, what is far away or gone comes last. */
const ORDER: Record<ItemState["kind"], number> = { claim: 0, buy: 1, locked: 2, owned: 3, no: 4 };

const GRID = "grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4";

export function Shop() {
  const { address, currency, kind } = usePlayer();
  const router = useRouter();
  const params = useSearchParams();
  const now = useNow(60);
  const { data: petState } = usePet(address);
  const shopQuery = useShop(currency);
  const wardrobeQuery = useWardrobe(address);
  const [open, setOpen] = useState<ShopItem | null>(null);

  const shop = shopQuery.data;
  const wardrobe = wardrobeQuery.data;
  const pet = petState?.pet ?? null;
  const closet = params.get("view") === "closet";
  const wanted = params.get("aisle");
  const aisle: Aisle = isAisle(wanted) ? wanted : closet ? "head" : "power";
  const go = (next: { closet?: boolean; aisle?: Aisle }) => {
    const query = new URLSearchParams();
    if (next.closet ?? closet) query.set("view", "closet");
    if (next.aisle) query.set("aisle", next.aisle);
    router.replace(`/app/shop?${query}`, { scroll: false });
  };

  const items = useMemo(() => {
    if (!shop || !wardrobe || !petState) return null;
    const all: readonly ShopItem[] = closet ? OUTFITS.filter((item) => wardrobe.owned.has(item.id)) : aisle === "power" ? CARE : OUTFITS.filter((item) => item.slot === aisle);
    const listed = all.filter((item) => closet || (isListed(item, shop) && (!oldFunctionsOnly(kind) || hasOldFunction(item)))).map((item) => ({ item, state: stateOf(item, shop, wardrobe, pet, now) }));
    // Power-ups keep their order: health comes and goes, and cards shouldn't jump.
    return closet || aisle === "power" ? listed : listed.sort((a, b) => ORDER[a.state.kind] - ORDER[b.state.kind]);
  }, [aisle, closet, kind, now, pet, petState, shop, wardrobe]);

  const failed = !items && (shopQuery.isError || wardrobeQuery.isError);
  const discount = currency === "USDT" && shop?.discount && now < shop.discount.endsAt ? shop.discount : null;
  const isWorn = (item: ShopItem) => wardrobe?.look[(item as Outfit).slot]?.id === item.id;
  const stage = pet ? stageFor(pet.xp) : EGG;

  return (
    <Page className="max-w-[84rem]">
      <h1 className="sr-only">Shop</h1>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[21rem_minmax(0,1fr)] lg:gap-10 xl:grid-cols-[24rem_minmax(0,1fr)]">
        <aside className="lg:sticky lg:top-[calc(var(--header)+2rem)] lg:self-start">
          <PetScene world={wardrobe?.look.scene} className="flex h-64 items-end justify-center rounded-[2rem] border border-white/10 sm:h-72 lg:h-[26rem]">
            <PetFigure stage={stage} look={wardrobe?.look} className="mb-4 w-44 sm:w-48 lg:w-72" />
          </PetScene>
        </aside>

        <section>
          <div className="mb-4 grid grid-cols-2 rounded-full bg-surface p-1 sm:w-72">
            {[{ label: "Shop", on: !closet, to: false }, { label: "Closet", on: closet, to: true }].map((tab) => (
              <button key={tab.label} type="button" aria-pressed={tab.on} onClick={() => go({ closet: tab.to })} className={cn("min-h-11 rounded-full text-sm font-semibold transition", tab.on ? "bg-white text-black" : "text-neutral-400 hover:text-white")}>
                {tab.label}{tab.to && wardrobe && wardrobe.owned.size > 0 && <span className="ml-1.5 tabular-nums opacity-60">{wardrobe.owned.size}</span>}
              </button>
            ))}
          </div>
          {!closet && (
            <div role="group" aria-label="Kinds of items" className="no-scrollbar -mx-4 mb-5 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
              {AISLES.map(({ id, label }) => (
                <button key={id} type="button" aria-pressed={aisle === id} onClick={() => go({ aisle: id })} className={cn("min-h-11 shrink-0 rounded-full border px-4 text-sm font-medium transition", aisle === id ? "border-gold bg-gold/15 text-gold-light" : "border-line text-neutral-300 hover:border-neutral-500")}>{label}</button>
              ))}
            </div>
          )}
          {!closet && aisle === "spirit" && <p className="mb-5 max-w-2xl text-sm leading-relaxed text-neutral-400">{SPIRIT_LORE}</p>}
          {!closet && discount && <p className="mb-5 rounded-2xl bg-gold/10 px-4 py-3 text-sm text-gold-light">{Number(discount.bps) / 100}% off everything for another {formatDuration(discount.endsAt - now)}.</p>}
          {!closet && shop?.closed && <p role="status" className="mb-5 rounded-2xl bg-raised px-4 py-3 text-sm text-neutral-300">The shop is taking a short break. You can still claim what you&apos;ve earned.</p>}

          {failed ? (
            <StatusCard tone="error" icon={<ShoppingBag size={22} />} title="Couldn't load the shop" action={<Button onClick={() => { void shopQuery.refetch(); void wardrobeQuery.refetch(); }}>Try again</Button>}>The network didn&apos;t answer.</StatusCard>
          ) : !items ? (
            <div className={GRID} role="status" aria-label="Loading">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-64 rounded-3xl" />)}</div>
          ) : items.length === 0 ? (
            <StatusCard icon={closet ? <Shirt size={22} /> : <ShoppingBag size={22} />} title={closet ? "Nothing in here yet" : "Coming soon"} action={closet && <Button onClick={() => go({ closet: false, aisle: "head" })}>Find something</Button>}>
              {closet ? "Three days in a row earns you your first cap. It's free." : "These aren't on the shelves yet."}
            </StatusCard>
          ) : (
            <div className={GRID}>
              {items.map(({ item, state }) => <ItemCard key={item.id} item={item} state={state} price={priceOf(item, shop, currency, now)} currency={currency} left={stockLeft(item, shop)} worn={isWorn(item)} onOpen={() => setOpen(item)} />)}
            </div>
          )}
        </section>
      </div>
      <ItemSheet item={open} onClose={() => setOpen(null)} />
    </Page>
  );
}
