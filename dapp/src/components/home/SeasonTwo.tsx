"use client";

import { PetFigure } from "@/components/pet/PetFigure";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import type { PastSeason } from "@/lib/game/pet";
import { STAGES } from "@/lib/game/stages";
import { formatDuration } from "@/lib/format";
import { useStored } from "@/hooks/useStored";
import { writeJson } from "@/lib/storage";

const KEY = "focuspet.season-2-seen";

/** Shown once to players who were here before the reset. */
export function SeasonTwo({ past }: { past: PastSeason | null }) {
  const open = useStored(KEY) === null;
  const close = () => writeJson(KEY, true);
  if (!past) return null;
  return (
    <Sheet open={open} onClose={close} title="Season 2 starts now" hideTitle className="sm:max-w-lg">
      <div className="text-center">
        <div aria-hidden className="mx-auto flex items-end justify-center">
          <PetFigure stage={STAGES[5]} still className="-mr-9 w-24 opacity-70" />
          <PetFigure stage={STAGES[9]} still className="z-10 w-48 drop-shadow-[0_0_30px_rgba(227,185,138,0.35)]" />
          <PetFigure stage={STAGES[7]} still className="-ml-9 w-24 opacity-70" />
        </div>
        <h2 className="mt-4 font-anton text-5xl leading-none uppercase">Season 2</h2>
        <p className="mt-3 text-neutral-300 text-pretty">Everyone is back to level 1, and the climb is steeper. Ten new forms, new gear, spirits, badges and worlds. Your items and shields came with you.</p>
        <p className="mt-3 text-sm text-neutral-400 text-pretty">Focus once to keep your username. Names nobody comes back for go to whoever asks first.</p>
        <div className="mt-5 flex items-center gap-4 rounded-2xl bg-raised p-4 text-left">
          {/* eslint-disable-next-line @next/next/no-img-element -- already the right size */}
          <img src="/badges/diamond.webp" alt="" className="size-14" />
          <p className="text-sm text-neutral-400"><strong className="block text-base text-white">You earned Original</strong>For your {formatDuration(past.focusTime)} of focus in Season 1.</p>
        </div>
        <Button className="mt-6 w-full" onClick={close}>Start fresh</Button>
      </div>
    </Sheet>
  );
}
