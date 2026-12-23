"use client";

import { useState } from "react";
import { PetFigure } from "@/components/pet/PetFigure";
import { PetScene } from "@/components/pet/PetScene";
import { Button } from "@/components/ui/Button";
import { EGG, STAGES } from "@/lib/game/stages";
import { useGame } from "@/providers/game";

const STEPS = [
  ["Focus", "Pick a time and put your phone down. A second of focus is worth about one XP."],
  ["Grow", "Your egg has ten forms. Each is harder to reach than the last."],
  ["Show up", "Come back each day to keep your pet healthy and build a streak."],
] as const;

export function HatchScreen() {
  const { hatch } = useGame();
  const [busy, setBusy] = useState(false);
  const onHatch = async () => {
    setBusy(true);
    await hatch();
    setBusy(false);
  };
  return (
    <main className="mx-auto grid w-full max-w-[84rem] gap-6 px-4 pt-4 pb-[calc(var(--tabs)+2rem)] sm:px-8 sm:pt-6 lg:min-h-[calc(100dvh-var(--header))] lg:grid-cols-[1.2fr_1fr] lg:items-stretch lg:gap-14 lg:py-8">
      <PetScene weather="sunny" className="flex min-h-80 items-center justify-center rounded-[2rem] border border-white/10 py-8 lg:min-h-[30rem]">
        <PetFigure stage={EGG} className="w-[min(18rem,60vw)] lg:w-[min(26rem,56dvh)]" />
        {/* What it could become, only just out of the dark. */}
        <div aria-hidden className="absolute inset-x-6 bottom-5 flex items-end justify-between opacity-60 lg:inset-x-10">
          {STAGES.slice(2, 10).map((stage) => (
            // eslint-disable-next-line @next/next/no-img-element -- already the right size
            <img key={stage.level} src={stage.image} alt="" className="w-[10%] brightness-0" />
          ))}
        </div>
      </PetScene>
      <div className="flex flex-col justify-center">
        <h1 className="text-4xl font-medium tracking-tight text-balance sm:text-5xl">There&apos;s something in this egg</h1>
        <p className="mt-3 text-lg text-neutral-400 text-pretty">It wakes up when you focus. It&apos;s free, and it&apos;s yours.</p>
        <Button size="lg" className="mt-7 w-full sm:w-auto sm:self-start" loading={busy} onClick={onHatch}>Get my egg</Button>
        <ol className="mt-9 space-y-5">
          {STEPS.map(([title, text], i) => (
            <li key={title} className="flex gap-4">
              <span aria-hidden className="w-7 shrink-0 font-anton text-3xl leading-none text-gold">{i + 1}</span>
              <p className="text-sm leading-relaxed text-neutral-400"><strong className="block text-base font-semibold text-white">{title}</strong>{text}</p>
            </li>
          ))}
        </ol>
      </div>
    </main>
  );
}
