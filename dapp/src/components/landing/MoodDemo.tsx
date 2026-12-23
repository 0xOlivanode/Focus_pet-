"use client";

import { useState } from "react";
import { Snowflake } from "lucide-react";
import { PetFigure } from "@/components/pet/PetFigure";
import { PetScene } from "@/components/pet/PetScene";
import { buttonClass } from "@/components/ui/Button";
import { DECAY_PER_DAY, moodFor, skyFor, type Weather } from "@/lib/game/pet";
import { STAGES } from "@/lib/game/stages";

const SAYS: Record<Weather, [title: string, text: string]> = {
  sunny: ["All clear", "Strong, bright and ready for the next session."],
  clear: ["All clear", "Strong, bright and ready for the next session."],
  cloudy: ["Clouding over", "A few days off. It has noticed."],
  windy: ["Wind's up", "It keeps looking at the door."],
  rainy: ["Raining", "It needs you. One session helps, and so does an apple."],
  stormy: ["Storm", "Thunder, lightning and almost nothing left."],
  ashen: ["Out cold", "Turned to stone, with one ember still glowing. Focus, or an elixir, wakes it. Nothing is lost."],
  snowy: ["On ice", "Going away? Freeze it. A Cryo Pod keeps its health exactly where it is for a week."],
};

/** Visitors move the health and see what it does to a pet. */
export function MoodDemo() {
  const [health, setHealth] = useState(10);
  const [frozen, setFrozen] = useState(false);
  const sky = skyFor(health, frozen);
  const [title, text] = SAYS[sky];
  const away = (100 - health) / DECAY_PER_DAY;
  return (
    <div className="grid items-center gap-8 lg:grid-cols-[1.25fr_1fr] lg:gap-20">
      <PetScene weather={sky} className="flex h-[26rem] items-end justify-center rounded-[2rem] border border-white/10 sm:h-[34rem]">
        <PetFigure stage={STAGES[4]} mood={moodFor(health, frozen)} className="mb-8 w-64 sm:w-[25rem]" />
      </PetScene>
      <div>
        <div aria-live="polite" className="min-h-40 sm:min-h-44">
          <p className="font-anton text-5xl leading-none uppercase sm:text-7xl">{title}</p>
          <p className="mt-4 max-w-md text-lg leading-relaxed text-neutral-400">{text}</p>
        </div>
        <label htmlFor="mood-health" className="flex items-baseline justify-between gap-4 font-semibold tabular-nums">
          <span>Health {health}%</span>
          <span className="text-sm font-normal text-neutral-400">{frozen ? "Frozen in time" : away === 0 ? "Here today" : `${away} ${away === 1 ? "day" : "days"} away`}</span>
        </label>
        <input id="mood-health" type="range" min={0} max={100} step={10} value={health} disabled={frozen} onChange={(event) => setHealth(Number(event.target.value))} className="mt-1 h-11 w-full cursor-pointer accent-gold disabled:cursor-not-allowed disabled:opacity-40" />
        <button type="button" aria-pressed={frozen} onClick={() => { setFrozen(!frozen); if (health === 0) setHealth(50); }} className={buttonClass(frozen ? "primary" : "secondary", "md", "mt-4")}>
          <Snowflake size={16} /> {frozen ? "Let it thaw" : "Freeze it"}
        </button>
      </div>
    </div>
  );
}
