import { cn } from "@/lib/cn";
import { percentOf } from "@/lib/format";
import { portraitOf } from "@/lib/game/look";
import type { Stage } from "@/lib/game/stages";

/** A pet's face in a circle, at any size. */
export function PetAvatar({ stage, className }: { stage: Stage; className?: string }) {
  const { size, left, top } = portraitOf(stage.level);
  return (
    <span aria-hidden className={cn("relative block shrink-0 overflow-hidden rounded-full bg-[radial-gradient(circle_at_50%_35%,#7a4a26,#2a1710)]", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- already the right size */}
      <img src={stage.image} alt="" draggable={false} className="absolute max-w-none object-contain" style={{ width: percentOf(size), height: percentOf(size), left: percentOf(left), top: percentOf(top) }} />
      <span className="absolute inset-0 rounded-full ring-1 ring-gold/70 ring-inset" />
    </span>
  );
}
