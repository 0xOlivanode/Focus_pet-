"use client";

import { useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Cloud, CloudLightning, CloudRain, Flame, Heart, Moon, Pencil, Shield, Shirt, Snowflake, Wind, Zap } from "lucide-react";
import { PetFigure } from "@/components/pet/PetFigure";
import { PetScene } from "@/components/pet/PetScene";
import { Meter } from "@/components/ui/Meter";
import { Pill } from "@/components/ui/Pill";
import { useNow } from "@/hooks/useNow";
import { cn } from "@/lib/cn";
import { formatDuration } from "@/lib/format";
import { hasBoost, hasOwnName, healthNow, isCalm, isNight, LOW_HEALTH, moodFor, petLabel, streakNow, weatherFor, type Pet, type Weather } from "@/lib/game/pet";
import type { Look } from "@/lib/game/shop";
import { growthFor } from "@/lib/game/stages";
import { play } from "@/lib/sound";

const THOUGHTS = {
  awake: ["One more session?", "I could do this all day.", "Phone down. Eyes up.", "We're getting stronger.", "Pick one thing. Start.", "Good to see you."],
  tired: ["Running low here…", "A session would help.", "I missed you."],
  asleep: ["…", "One ember left.", "Still in here."],
  frozen: ["Brrr.", "See you when it melts.", "Safe in here. Go live a little."],
} as const;

/** Bad weather gets a name. Nice weather explains itself, and frozen pets have a countdown. */
const FORECAST: Partial<Record<Weather, { icon: ReactNode; name: string }>> = {
  cloudy: { icon: <Cloud size={14} className="text-slate-300" />, name: "Cloudy" },
  windy: { icon: <Wind size={14} className="text-amber-200" />, name: "Windy" },
  rainy: { icon: <CloudRain size={14} className="text-sky-300" />, name: "Raining" },
  stormy: { icon: <CloudLightning size={14} className="text-violet-300" />, name: "Storm" },
  ashen: { icon: <Moon size={14} className="text-neutral-300" />, name: "Out cold" },
};

interface PetCardProps {
  pet: Pet;
  look: Look;
  onEdit: () => void;
  onCloset: () => void;
  onLevels: () => void;
}

export function PetCard({ pet, look, onEdit, onCloset, onLevels }: PetCardProps) {
  const now = useNow();
  const [poke, setPoke] = useState(0);
  const health = healthNow(pet, now);
  const streak = streakNow(pet, now);
  const mood = moodFor(health, isCalm(pet, now));
  const weather = weatherFor(pet, now);
  const forecast = FORECAST[weather];
  const growth = growthFor(pet.xp);
  const thoughts = THOUGHTS[mood];

  const onPoke = () => {
    play("tap");
    setPoke((n) => n + 1);
  };

  return (
    <PetScene world={look.scene} weather={weather} night={isNight(new Date(now * 1000))} className="flex min-h-[27rem] flex-col rounded-[2rem] border border-white/10 sm:min-h-[32rem] lg:min-h-[34rem]">
      <div className="relative z-10 flex items-start justify-between gap-2 p-4 sm:p-5">
        <div className="flex flex-wrap gap-2">
          <Pill icon={<Flame size={14} className={streak ? "text-orange-400" : "text-neutral-500"} />} title="Days in a row">{streak || "No"} {streak ? (streak === 1 ? "day" : "days") : "streak"}</Pill>
          {pet.shieldCount > 0 && <Pill icon={<Shield size={14} className="text-teal-300" />} title="Streak shields">{pet.shieldCount}</Pill>}
          {hasBoost(pet, now) && <Pill icon={<Zap size={14} className="text-yellow-300" />} title="Double XP">2x · {formatDuration(pet.boostEndTime - now)}</Pill>}
          {isCalm(pet, now) && <Pill icon={<Snowflake size={14} className="text-sky-300" />} title="Health is frozen">{formatDuration(pet.calmUntil - now)}</Pill>}
          {forecast && <Pill icon={forecast.icon} title="The weather clears up as its health does">{forecast.name}</Pill>}
        </div>
        <button type="button" onClick={onCloset} className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-white px-4 text-sm font-semibold text-black transition hover:bg-neutral-200 active:scale-95">
          <Shirt size={16} /> Closet
        </button>
      </div>

      <div className="relative flex flex-1 items-end justify-center px-4 pt-10">
        <AnimatePresence>
          {poke > 0 && (
            <motion.p key={poke} initial={{ opacity: 0, y: 10, scale: 0.9 }} animate={{ opacity: [0, 1, 1, 0], y: 0, scale: 1 }} transition={{ duration: 2.6, times: [0, 0.08, 0.8, 1] }} className="pointer-events-none absolute top-0 z-10 rounded-2xl bg-white px-4 py-2 text-sm font-medium text-black shadow-xl">
              {thoughts[poke % thoughts.length]}
            </motion.p>
          )}
        </AnimatePresence>
        <button type="button" onClick={onPoke} aria-label={`Say hi to ${petLabel(pet)}`} className="w-[min(17rem,68vw)] rounded-3xl outline-offset-4 sm:w-80 lg:w-[min(24rem,46dvh)]">
          <span key={poke} className={cn("block", poke > 0 && "poked")}>
            <PetFigure stage={growth.stage} look={look} mood={mood} />
          </span>
        </button>
      </div>

      <div className="bg-linear-to-t from-black/90 via-black/70 to-transparent px-4 pt-10 pb-4 sm:px-6 sm:pb-6">
        <div className="flex items-end justify-between gap-4">
          <button type="button" onClick={onEdit} className="group min-w-0 text-left">
            <span className="flex items-center gap-2">
              <span className="truncate font-outfit text-2xl font-semibold sm:text-3xl">{petLabel(pet)}</span>
              <Pencil size={14} className="shrink-0 text-neutral-400 transition group-hover:text-white" />
            </span>
            <span className="block truncate text-sm text-neutral-400">{pet.username ? `@${pet.username}` : hasOwnName(pet) ? "Pick a username" : "Give it a name"}</span>
          </button>
          <button type="button" onClick={onLevels} className="shrink-0 text-right">
            <span className="block font-anton text-2xl leading-none uppercase sm:text-3xl">{growth.stage.name}</span>
            <span className="text-sm text-gold-light">Level {growth.stage.level} of 10</span>
          </button>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-4 text-xs text-neutral-300 tabular-nums">
          <div>
            <p className="mb-1.5 flex items-center justify-between"><span className="inline-flex items-center gap-1.5"><Heart size={13} className="text-rose-400" /> Health</span>{health}%</p>
            <Meter value={health} label="Health" bar={health <= LOW_HEALTH ? "bg-red-500" : "bg-rose-400"} />
          </div>
          <div>
            <p className="mb-1.5 flex items-center justify-between gap-2"><span className="inline-flex items-center gap-1.5"><Zap size={13} className="text-gold-light" /> XP</span><span className="truncate">{growth.next ? `${growth.xpToNext.toLocaleString("en-US")} to ${growth.next.name}` : pet.xp.toLocaleString("en-US")}</span></p>
            <Meter value={growth.percent} label="Progress to the next level" />
          </div>
        </div>
      </div>
    </PetScene>
  );
}
