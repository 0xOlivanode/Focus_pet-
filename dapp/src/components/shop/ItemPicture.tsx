import { Aura } from "@/components/pet/Aura";
import { isOutfit, type ShopItem } from "@/config/items";
import { cn } from "@/lib/cn";

/** An item's picture, whatever kind it is. Fills its parent. */
export function ItemPicture({ item, className }: { item: ShopItem; className?: string }) {
  if (!item.image) return <span className={cn("relative block size-full", className)}><Aura id={item.id} swatch /></span>;
  const world = isOutfit(item) && item.slot === "scene";
  return (
    // eslint-disable-next-line @next/next/no-img-element -- already the right size
    <img src={world ? item.image.replace(".webp", "-small.webp") : item.image} alt="" loading="lazy" decoding="async" draggable={false} className={cn("size-full", world ? "object-cover" : "object-contain", className)} />
  );
}
