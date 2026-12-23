import type { CSSProperties } from "react";
import type { Outfit } from "@/config/items";
import { cn } from "@/lib/cn";
import { percentOf } from "@/lib/format";
import { placementOf } from "@/lib/game/look";
import type { Mood } from "@/lib/game/pet";
import type { Look } from "@/lib/game/shop";
import type { Stage } from "@/lib/game/stages";
import { Aura } from "./Aura";
import css from "./PetFigure.module.css";

const MOTION: Record<Mood, string> = { awake: "breathe", tired: "droop", asleep: "", frozen: "" };
const TONE: Record<Mood, string> = { awake: "", tired: "saturate-60", asleep: css.stone, frozen: css.cold };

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

/** A slab of ice around the pet. */
function Ice({ pet, tall }: { pet: string; tall: boolean }) {
  return (
    <span aria-hidden className={cn(css.ice, tall && css.tall)}>
      <span className={css.chill} style={{ maskImage: `url(${pet})` }} />
      {/* eslint-disable-next-line @next/next/no-img-element -- already the right size */}
      <img src="/scenes/ice.webp" alt="" draggable={false} className={css.slab} />
      <span className={css.glint} />
      <span className={css.mist} />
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
      <div className={cn("absolute inset-0 transition-[filter] duration-700", !still && MOTION[mood], TONE[mood])}>
        {/* eslint-disable-next-line @next/next/no-img-element -- already the right size */}
        <img src={stage.image} alt={`${stage.name}, a level ${stage.level} pet`} draggable={false} className="size-full object-contain" />
        {eyes && <Worn item={eyes} level={stage.level} />}
        {head && <Worn item={head} level={stage.level} />}
      </div>
      {/* Turned to stone, with one ember left inside: it can still be woken. */}
      {mood === "asleep" && <span aria-hidden className={css.ember} style={{ maskImage: `url(${stage.image})` }} />}
      {mood === "frozen" && <Ice pet={stage.image} tall={!!head} />}
      {/* A spirit is never caught by the ice. It waits beside it. */}
      {spirit && <Worn item={spirit} level={stage.level} className={cn("drop-shadow-[0_0_14px_rgba(255,255,255,0.18)] transition-opacity duration-700", !still && "float", mood === "asleep" && "opacity-55")} />}
    </div>
  );
}
