import type { CSSProperties } from "react";
import type { Outfit } from "@/config/items";
import { cn } from "@/lib/cn";
import { percentOf } from "@/lib/format";
import { placementOf } from "@/lib/game/look";
import type { Look } from "@/lib/game/shop";
import type { Stage } from "@/lib/game/stages";
import { Aura } from "./Aura";

export type Mood = "awake" | "tired" | "asleep";

function Worn({ item, level, className }: { item: Outfit; level: number; className?: string }) {
  if (item.slot === "aura" || item.slot === "scene" || !item.fit || !item.image) return null;
  const { x, width, bottom, middle } = placementOf(item.slot, level, item.fit);
  const style: CSSProperties = {
    left: percentOf(x), width: percentOf(width),
    ...(bottom !== undefined ? { bottom: percentOf(1 - bottom), translate: "-50% 0" } : { top: percentOf(middle!), translate: "-50% -50%" }),
  };
  return (
    <span className="absolute" style={style}>
      {/* eslint-disable-next-line @next/next/no-img-element -- already the right size */}
      <img src={item.image} alt="" draggable={false} className={cn("block w-full", className)} />
    </span>
  );
}

interface PetFigureProps {
  stage: Stage;
  look?: Look;
  mood?: Mood;
  /** Stands still, e.g. in lists. */
  still?: boolean;
  className?: string;
}

/** A pet with everything it wears, in a square of any size. */
export function PetFigure({ stage, look = {}, mood = "awake", still = false, className }: PetFigureProps) {
  const { head, eyes, spirit, aura } = look;
  return (
    <div className={cn("relative aspect-square select-none", className)}>
      {aura && mood !== "asleep" && <Aura id={aura.id} />}
      {/* Outfits move with the body, so they always line up. */}
      <div className={cn("absolute inset-0 transition-[filter] duration-700", !still && (mood === "awake" ? "breathe" : "droop"), mood === "tired" && "saturate-60", mood === "asleep" && "brightness-50 grayscale")}>
        {/* eslint-disable-next-line @next/next/no-img-element -- already the right size */}
        <img src={stage.image} alt={`${stage.name}, a level ${stage.level} pet`} draggable={false} className="size-full object-contain" />
        {eyes && <Worn item={eyes} level={stage.level} />}
        {head && <Worn item={head} level={stage.level} />}
      </div>
      {spirit && <Worn item={spirit} level={stage.level} className={cn("drop-shadow-[0_0_14px_rgba(255,255,255,0.18)]", !still && "float")} />}
    </div>
  );
}
