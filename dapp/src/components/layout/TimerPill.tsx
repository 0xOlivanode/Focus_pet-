"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Pause } from "lucide-react";
import { useSecondsLeft } from "@/hooks/useSecondsLeft";
import { formatClock } from "@/lib/format";
import { useFocusTimer } from "@/providers/focus-timer";

/** Keeps a running session in sight on every other page. */
export function TimerPill() {
  const { timer } = useFocusTimer();
  const left = useSecondsLeft(timer);
  if (usePathname() === "/app" || timer.status === "idle") return null;
  return (
    <Link href="/app" aria-label="Back to your focus session" className="flex min-h-10 items-center gap-2 rounded-full border border-gold/50 bg-gold/10 px-3 text-xs font-semibold tabular-nums text-gold-light">
      {timer.status === "paused" ? <Pause size={12} /> : <span aria-hidden className="size-2 animate-pulse rounded-full bg-gold" />}
      {formatClock(left)}
    </Link>
  );
}
