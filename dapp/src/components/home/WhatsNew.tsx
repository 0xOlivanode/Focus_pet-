"use client";

import { PetFigure } from "@/components/pet/PetFigure";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { formatDuration } from "@/lib/format";
import type { Pet } from "@/lib/game/pet";
import { STAGES, stageFor } from "@/lib/game/stages";

/** Shown once to players who were here before the relaunch. */
export function WhatsNew({ pet, open, onClose }: { pet: Pet; open: boolean; onClose: () => void }) {
  const stage = stageFor(pet.xp);
  return (
    <Sheet open={open} onClose={onClose} title="Welcome to the new FocusPet" hideTitle className="sm:max-w-lg">
      <div className="text-center">
        <div aria-hidden className="mx-auto flex items-end justify-center">
          <PetFigure stage={STAGES[5]} still className="-mr-9 w-24 opacity-70" />
          <PetFigure stage={STAGES[9]} still className="z-10 w-48 drop-shadow-[0_0_30px_rgba(227,185,138,0.35)]" />
          <PetFigure stage={STAGES[7]} still className="-ml-9 w-24 opacity-70" />
        </div>
        <h2 className="mt-4 font-anton text-4xl min-[360px]:text-5xl leading-none uppercase text-balance">The new FocusPet</h2>
        <p className="mt-3 text-neutral-300 text-pretty">Ten levels, new gear, spirits, badges and worlds. All your XP, items and shields came with you.</p>
        <div className="mt-5 flex items-center gap-4 rounded-2xl bg-raised p-4 text-left">
          {/* eslint-disable-next-line @next/next/no-img-element -- already the right size */}
          <img src={stage.image} alt="" className="size-16 shrink-0 object-contain" />
          <p className="text-sm text-neutral-400">
            <strong className="block text-base text-white">Your pet is now {stage.name}, level&nbsp;{stage.level}</strong>
            {pet.totalFocusTime >= 60 ? `Earned with ${formatDuration(pet.totalFocusTime)} of focus. ` : ""}The levels are new, so it may look different.
          </p>
        </div>
        <Button className="mt-6 w-full" onClick={onClose}>Take a look</Button>
      </div>
    </Sheet>
  );
}
