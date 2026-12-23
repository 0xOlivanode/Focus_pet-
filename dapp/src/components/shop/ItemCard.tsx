import { Check, Lock } from "lucide-react";
import { Meter } from "@/components/ui/Meter";
import { isOutfit, type ShopItem } from "@/config/items";
import { cn } from "@/lib/cn";
import type { Currency } from "@/lib/game/actions";
import type { ItemState, Price } from "@/lib/game/shop";
import { ItemPicture } from "./ItemPicture";
import { PriceTag } from "./PriceTag";

interface ItemCardProps {
  item: ShopItem;
  state: ItemState;
  price: Price;
  currency: Currency;
  /** How many are left, for limited items. */
  left: number | null;
  worn: boolean;
  onOpen: () => void;
}

function Status({ state, price, currency, worn }: Pick<ItemCardProps, "state" | "price" | "currency" | "worn">) {
  switch (state.kind) {
    case "buy": return <PriceTag price={price} currency={currency} className="text-sm" />;
    case "claim": return <span className="rounded-full bg-gold px-3 py-1 text-xs font-semibold text-black">Claim</span>;
    case "owned": return <span className={cn("inline-flex items-center gap-1 text-sm font-medium", worn ? "text-emerald-400" : "text-neutral-400")}>{worn && <Check size={14} />}{worn ? "Wearing" : "Owned"}</span>;
    case "locked": return <span className="inline-flex items-center gap-1.5 text-sm text-neutral-400"><Lock size={12} />{state.unlock.short}</span>;
    case "no": return <span className="text-sm text-neutral-500">{state.reason}</span>;
  }
}

export function ItemCard({ item, state, price, currency, left, worn, onOpen }: ItemCardProps) {
  const world = isOutfit(item) && item.slot === "scene";
  const locked = state.kind === "locked";
  return (
    <button type="button" onClick={onOpen} className={cn("group flex flex-col overflow-hidden rounded-3xl border bg-surface text-left transition duration-200 hover:border-neutral-600 active:scale-[0.98]", worn ? "border-emerald-500/40" : state.kind === "claim" ? "border-gold" : "border-line")}>
      <span className={cn("relative block w-full overflow-hidden bg-raised", world ? "aspect-[4/3]" : "aspect-square bg-[radial-gradient(circle_at_50%_60%,#3a2a1d,transparent_65%)] p-[14%]")}>
        <span className={cn("block size-full transition duration-300 group-hover:scale-105", locked && "opacity-55 saturate-50")}><ItemPicture item={item} /></span>
        {left !== null && left > 0 && <span className="absolute top-3 left-3 rounded-full bg-black/70 px-2.5 py-1 text-xs font-medium text-gold-light tabular-nums">{left.toLocaleString("en-US")} left</span>}
      </span>
      <span className="flex w-full flex-1 flex-col p-3.5 sm:p-4">
        <span className="leading-snug font-semibold">{item.name}</span>
        <span className="mt-0.5 mb-3 text-[13px] leading-snug text-neutral-400">{item.power?.xpPercent ? `+${item.power.xpPercent}% XP` : item.tag}</span>
        <span className="mt-auto flex min-h-6 items-center"><Status state={state} price={price} currency={currency} worn={worn} /></span>
        {locked && <Meter value={state.unlock.progress * 100} label={state.unlock.label} className="mt-2.5 w-full" />}
      </span>
    </button>
  );
}
