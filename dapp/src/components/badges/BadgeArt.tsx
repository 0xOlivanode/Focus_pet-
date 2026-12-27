import { cn } from "@/lib/cn";
import type { Badge } from "@/lib/game/badges";

/** A medal. Dark until it's earned. */
export function BadgeArt({ badge, earned = true, onReady, className }: {
  badge: Badge;
  earned?: boolean;
  /** Shown right away, so load it now and say when it's there. */
  onReady?: () => void;
  className?: string;
}) {
  const loading = onReady ? "eager" : "lazy";
  return (
    <span className={cn("relative block aspect-square", !earned && "opacity-35 grayscale", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- already the right size */}
      <img ref={onReady && ((img) => { if (img?.complete && img.naturalWidth > 0) onReady(); })} onLoad={onReady} src={badge.image} alt="" loading={loading} className="size-full object-contain" />
      {/* eslint-disable-next-line @next/next/no-img-element -- already the right size */}
      {badge.portrait && <img src={badge.portrait} alt="" loading={loading} className={cn("absolute inset-[23%] size-[54%] object-contain", !earned && "brightness-0")} />}
    </span>
  );
}
