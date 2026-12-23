"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";
import { formatDuration, plural } from "@/lib/format";
import type { DayTotal } from "@/lib/game/history";

const dayName = (start: number, options: Intl.DateTimeFormatOptions) => new Date(start * 1000).toLocaleDateString("en-GB", { timeZone: "UTC", ...options });
const NICE_STEPS = [300, 600, 900, 1_800, 3_600, 7_200, 10_800, 14_400, 21_600, 43_200];

/** A round number of minutes or hours that gives at most three lines. */
const stepFor = (max: number) => NICE_STEPS.find((step) => max / step <= 3) ?? 43_200;

/** Focus time for each day. Tap, hover or use the arrow keys to read one. */
export function FocusChart({ days }: { days: DayTotal[] }) {
  const [picked, setPicked] = useState<number | null>(null);
  const most = Math.max(...days.map((day) => day.seconds), 600);
  const step = stepFor(most);
  const top = Math.ceil(most / step) * step;
  const lines = Array.from({ length: top / step }, (_, i) => (i + 1) * step);
  const day = days[picked ?? days.length - 1];
  const every = days.length > 10 ? 7 : 1;

  return (
    <figure>
      <figcaption aria-live="polite" className="mb-5">
        <span className="block font-outfit text-3xl font-semibold tabular-nums">{day.seconds ? formatDuration(day.seconds) : "No focus"}</span>
        <span className="text-sm text-neutral-400">{picked === null || picked === days.length - 1 ? "Today" : dayName(day.start, { weekday: "long", day: "numeric", month: "short" })}{day.sessions > 0 && ` · ${plural(day.sessions, "session")} · ${day.xp.toLocaleString("en-US")} XP`}</span>
      </figcaption>
      <div className="relative h-44 pr-11 sm:h-52" onPointerLeave={() => setPicked(null)}>
        {lines.map((line) => (
          <div key={line} aria-hidden className="absolute inset-x-0 border-t border-white/[0.07]" style={{ bottom: `${(line / top) * 100}%` }}>
            <span className="absolute right-0 -translate-y-1/2 bg-surface pl-2 text-[11px] text-neutral-500 tabular-nums">{formatDuration(line).replace(" min", "m")}</span>
          </div>
        ))}
        <div className="relative flex h-full items-end border-b border-line">
          {days.map((d, i) => (
            <button
              key={d.start}
              type="button"
              tabIndex={i === (picked ?? days.length - 1) ? 0 : -1}
              aria-label={`${dayName(d.start, { day: "numeric", month: "long" })}: ${d.seconds ? formatDuration(d.seconds) : "no focus"}`}
              onPointerEnter={() => setPicked(i)}
              onFocus={() => setPicked(i)}
              onClick={() => setPicked(i)}
              onKeyDown={(e) => {
                const next = e.key === "ArrowLeft" ? e.currentTarget.previousElementSibling : e.key === "ArrowRight" ? e.currentTarget.nextElementSibling : null;
                if (next instanceof HTMLElement) { e.preventDefault(); next.focus(); }
              }}
              className="group flex h-full flex-1 items-end px-px outline-none sm:px-[3px]"
            >
              <span className={cn("block w-full max-w-10 mx-auto rounded-t-[4px] transition-colors", d.seconds === 0 && "opacity-0", i === (picked ?? days.length - 1) ? "bg-gold-light" : "bg-gold/60 group-hover:bg-gold", "group-focus-visible:ring-2 group-focus-visible:ring-white")} style={{ height: `max(3px, ${(d.seconds / top) * 100}%)` }} />
            </button>
          ))}
        </div>
      </div>
      <div aria-hidden className="mt-2 flex pr-11 text-[11px] text-neutral-500">
        {days.map((d, i) => <span key={d.start} className="flex-1 text-center whitespace-nowrap">{(days.length - 1 - i) % every === 0 ? dayName(d.start, every > 1 ? { day: "numeric", month: "short" } : { weekday: "short" }) : ""}</span>)}
      </div>
    </figure>
  );
}
