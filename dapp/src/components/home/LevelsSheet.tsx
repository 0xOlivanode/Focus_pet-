"use client";

import { Lock } from "lucide-react";
import { Meter } from "@/components/ui/Meter";
import { Sheet } from "@/components/ui/Sheet";
import { cn } from "@/lib/cn";
import { formatDuration } from "@/lib/format";
import { growthFor, STAGES } from "@/lib/game/stages";

/** All ten forms. The ones ahead are only shapes. */
export function LevelsSheet({ xp, open, onClose }: { xp: number; open: boolean; onClose: () => void }) {
  const { stage: now, next, percent, xpToNext } = growthFor(xp);
  return (
    <Sheet open={open} onClose={onClose} title="Ten forms" description={next ? `About ${formatDuration(xpToNext)} of focus until ${next.name}. Streaks and boosts get you there sooner.` : "You've reached the last one."} className="sm:max-w-2xl">
      {next && <Meter value={percent} label={`Progress to ${next.name}`} className="mb-5" />}
      <ol className="grid grid-cols-2 gap-3 min-[420px]:grid-cols-3 sm:grid-cols-5">
        {STAGES.map((stage) => {
          const reached = stage.level <= now.level;
          return (
            <li key={stage.level} aria-current={stage.level === now.level || undefined} className={cn("relative flex flex-col items-center rounded-2xl border px-2 pt-3 pb-3.5 text-center", stage.level === now.level ? "border-gold bg-gold/10" : "border-line bg-raised")}>
              {/* eslint-disable-next-line @next/next/no-img-element -- already the right size */}
              <img src={stage.image} alt="" loading="lazy" className={cn("size-24 object-contain", !reached && "opacity-70 brightness-0 drop-shadow-[0_0_1px_rgba(227,185,138,0.9)]")} />
              {!reached && <Lock aria-hidden size={13} className="absolute top-3 right-3 text-neutral-500" />}
              <p className={cn("mt-2 font-anton text-lg leading-none uppercase", !reached && "text-neutral-400")}>{stage.name}</p>
              <p className="mt-1 text-xs text-neutral-500 tabular-nums">{stage.from ? `${stage.from.toLocaleString("en-US")} XP` : "Start"}</p>
            </li>
          );
        })}
      </ol>
    </Sheet>
  );
}
