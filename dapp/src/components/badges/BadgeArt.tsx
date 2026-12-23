import { cn } from "@/lib/cn";
import type { Badge } from "@/lib/game/badges";

/** A medal. Dark until it's earned. */
export function BadgeArt({ badge, earned = true, className }: { badge: Badge; earned?: boolean; className?: string }) {
  return (
    <span className={cn("relative block aspect-square", !earned && "opacity-35 grayscale", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- already the right size */}
      <img src={badge.image} alt="" loading="lazy" className="size-full object-contain" />
      {/* eslint-disable-next-line @next/next/no-img-element -- already the right size */}
      {badge.portrait && <img src={badge.portrait} alt="" loading="lazy" className={cn("absolute inset-[23%] size-[54%] object-contain", !earned && "brightness-0")} />}
    </span>
  );
}
