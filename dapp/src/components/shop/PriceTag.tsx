import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format";
import type { Currency } from "@/lib/game/actions";
import type { Price } from "@/lib/game/shop";

export function PriceTag({ price, currency, className }: { price: Price; currency: Currency; className?: string }) {
  return (
    <span className={cn("inline-flex items-baseline gap-1.5 font-semibold tabular-nums", className)}>
      {formatMoney(price.amount, currency)}
      {price.before !== null && <s className="text-[0.8em] font-normal text-neutral-500">{formatMoney(price.before, currency)}</s>}
    </span>
  );
}
