"use client";

import { useState } from "react";
import * as Slider from "@radix-ui/react-slider";
import { Bell, Pause, Play, Square } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { usePush } from "@/hooks/usePush";
import { useNow } from "@/hooks/useNow";
import { useSecondsLeft } from "@/hooks/useSecondsLeft";
import { cn } from "@/lib/cn";
import { formatClock, formatDuration } from "@/lib/format";
import { MIN_SESSION_SECONDS } from "@/lib/game/actions";
import { FOCUS_TAGS, tagLabel } from "@/lib/game/focus-tags";
import { focusedToday, hasBoost, streakBonus, streakNow, type Pet } from "@/lib/game/pet";
import type { Look } from "@/lib/game/shop";
import { DEFAULT_DURATION, DURATIONS, PRESETS } from "@/lib/game/timer";
import { useFocusTimer } from "@/providers/focus-timer";

/** What a session should earn, by the contract's own sum. */
function expectedXp(seconds: number, pet: Pet, look: Look, now: number) {
  const streak = streakNow(pet, now) + (focusedToday(pet, now) ? 0 : 1);
  const bonus = streakBonus(streak) + (look.spirit?.power?.xpPercent ?? 0);
  const boosted = hasBoost(pet, now);
  return { xp: Math.floor(seconds * (1 + bonus / 100)) * (boosted ? 2 : 1), bonus, boosted };
}

function Tags() {
  const { tag, setTag } = useFocusTimer();
  return (
    <fieldset>
      <legend className="mb-3 text-sm text-neutral-400">What are you focusing on?</legend>
      <div className="flex flex-wrap gap-2">
        {FOCUS_TAGS.map(({ id, label }) => (
          <button key={id} type="button" aria-pressed={tag === id} onClick={() => setTag(tag === id ? null : id)} className={cn("min-h-10 rounded-full border px-4 text-sm font-medium transition active:scale-95", tag === id ? "border-gold bg-gold/15 text-gold-light" : "border-line text-neutral-300 hover:border-neutral-500")}>
            {label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function Setup({ pet, look }: { pet: Pet; look: Look }) {
  const { start } = useFocusTimer();
  const [seconds, setSeconds] = useState(DEFAULT_DURATION);
  const now = useNow();
  const { xp, bonus, boosted } = expectedXp(seconds, pet, look, now);
  const extras = [bonus > 0 && `+${bonus}% bonus`, boosted && "2x active"].filter(Boolean).join(" · ");
  return (
    <>
      <Tags />
      <div className="flex flex-1 flex-col justify-center py-7 text-center">
        <p className="font-outfit text-[clamp(4.5rem,21vw,7rem)] leading-none font-semibold tracking-tight tabular-nums lg:text-[clamp(4.5rem,8.5vw,7.5rem)]">{formatClock(seconds)}</p>
        <p className="mt-3 text-sm text-neutral-400">About <strong className="font-semibold text-white tabular-nums">{xp.toLocaleString("en-US")} XP</strong>{extras && ` · ${extras}`}</p>
      </div>
      <Slider.Root value={[Math.max(0, DURATIONS.indexOf(seconds))]} max={DURATIONS.length - 1} step={1} onValueChange={([i]) => setSeconds(DURATIONS[i])} className="relative flex h-11 touch-none items-center select-none">
        <Slider.Track className="relative h-1.5 grow rounded-full bg-white/10"><Slider.Range className="absolute h-full rounded-full bg-gold" /></Slider.Track>
        <Slider.Thumb aria-label="Session length" aria-valuetext={formatDuration(seconds)} className="block size-7 rounded-full border-4 border-surface bg-white shadow-lg ring-gold transition-shadow outline-none hover:ring-2 focus-visible:ring-2" />
      </Slider.Root>
      <div className="mt-3 grid grid-cols-5 gap-2">
        {PRESETS.map((preset) => (
          <button key={preset} type="button" aria-pressed={seconds === preset} onClick={() => setSeconds(preset)} className={cn("min-h-11 rounded-xl text-sm font-medium tabular-nums transition active:scale-95", seconds === preset ? "bg-white text-black" : "bg-raised text-neutral-300 hover:text-white")}>
            {preset < 60 ? `${preset}s` : `${preset / 60}m`}
          </button>
        ))}
      </div>
      {/* On phones the button stays within reach of a thumb, above the tabs. */}
      <div className="max-md:fixed max-md:inset-x-0 max-md:bottom-(--tabs) max-md:z-40 max-md:bg-linear-to-t max-md:from-black max-md:from-60% max-md:px-4 max-md:pt-8 max-md:pb-3 md:mt-6">
        <Button size="lg" className="w-full text-base" icon={<Play size={18} fill="currentColor" />} onClick={() => start(seconds)}>Start focusing</Button>
      </div>
    </>
  );
}

const RADIUS = 46;
const AROUND = 2 * Math.PI * RADIUS;

function Running() {
  const { timer, tag, pause, resume, stop, finishNow } = useFocusTimer();
  const push = usePush();
  const [ending, setEnding] = useState(false);
  const left = useSecondsLeft(timer);
  if (timer.status === "idle") return null;
  const paused = timer.status === "paused";
  const done = timer.duration - left;
  const close = () => setEnding(false);
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 py-2">
      <div className="relative aspect-square w-[min(19rem,78vw)]">
        <svg aria-hidden viewBox="0 0 100 100" className="size-full -rotate-90">
          <circle cx="50" cy="50" r={RADIUS} fill="none" strokeWidth="2.5" className="stroke-white/10" />
          <circle cx="50" cy="50" r={RADIUS} fill="none" strokeWidth="2.5" strokeLinecap="round" strokeDasharray={AROUND} strokeDashoffset={AROUND * (1 - done / timer.duration)} className={cn("transition-[stroke-dashoffset] duration-1000 ease-linear", paused ? "stroke-neutral-500" : "stroke-gold")} />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <p role="timer" className={cn("font-outfit text-6xl font-semibold tracking-tight tabular-nums", left >= 3600 && "text-5xl", paused && "text-neutral-400")}>{formatClock(left)}</p>
          <p className="mt-2 text-sm text-neutral-400">{paused ? "Paused" : tag ? `${tagLabel(tag)} in progress` : "Stay with it"}</p>
        </div>
      </div>
      <div className="flex w-full max-w-sm gap-3">
        <Button variant="secondary" size="lg" className="flex-1 px-4" icon={<Square size={15} />} onClick={() => setEnding(true)}>End</Button>
        <Button size="lg" className="flex-[1.6] px-4" icon={paused ? <Play size={17} fill="currentColor" /> : <Pause size={17} fill="currentColor" />} onClick={paused ? resume : pause}>{paused ? "Resume" : "Pause"}</Button>
      </div>
      <p className="max-w-xs text-center text-xs leading-relaxed text-neutral-500">You can close the app. The clock keeps going, and your session waits for you.</p>
      {push.state === "off" && <Button variant="ghost" size="sm" className="-mt-5" icon={<Bell size={14} />} loading={push.busy} onClick={() => void push.toggle()}>Tell me when it&apos;s done</Button>}

      <Sheet open={ending} onClose={close} title="End this session?" description={done >= MIN_SESSION_SECONDS ? `You've focused for ${formatDuration(done)}. Save it, or keep going.` : "It's too short to count yet. Sessions need at least 30 seconds."}>
        <div className="flex flex-col gap-3">
          <Button onClick={close}>Keep going</Button>
          {done >= MIN_SESSION_SECONDS && <Button variant="gold" onClick={() => { close(); finishNow(); }}>End and save {formatDuration(done)}</Button>}
          <Button variant="ghost" onClick={() => { close(); stop(); }}>Discard it</Button>
        </div>
      </Sheet>
    </div>
  );
}

export function FocusPanel({ pet, look }: { pet: Pet; look: Look }) {
  const { timer } = useFocusTimer();
  return (
    <section aria-label="Focus timer" className="flex flex-col rounded-[2rem] border border-line bg-surface p-5 sm:p-7">
      {timer.status === "idle" ? <Setup pet={pet} look={look} /> : <Running />}
    </section>
  );
}
