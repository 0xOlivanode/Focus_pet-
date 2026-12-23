"use client";

// The focus timer, kept above the pages so it runs on while the player visits
// the shop or the leaderboard.
import { createContext, useCallback, useContext, useEffect, useMemo, type ReactNode } from "react";
import { useStored } from "@/hooks/useStored";
import { useWakeLock } from "@/hooks/useWakeLock";
import { cancelReminder, scheduleReminder } from "@/lib/push";
import { formatClock } from "@/lib/format";
import { FOCUS_KEYS, rememberTag, toTag, type FocusTag } from "@/lib/game/focus-tags";
import { MIN_SESSION_SECONDS } from "@/lib/game/actions";
import { begin, parseTimer, pause, resume, secondsLeft, type TimerState } from "@/lib/game/timer";
import { play } from "@/lib/sound";
import { readJson, removeKey, writeJson } from "@/lib/storage";
import { useGame } from "./game";
import { useSession } from "./session";

const KEY = "focus-session";

interface FocusTimer {
  timer: TimerState;
  /** What the player is focusing on, if they said. */
  tag: FocusTag | null;
  setTag: (tag: FocusTag | null) => void;
  start: (seconds: number) => void;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  /** End early and keep the time focused so far. */
  finishNow: () => void;
}

const FocusTimerContext = createContext<FocusTimer | null>(null);

export function FocusTimerProvider({ children }: { children: ReactNode }) {
  const { player } = useSession();
  const { finishSession } = useGame();
  const address = player?.address;
  // Saved on the device, so it survives a reload and is the same in every tab.
  const saved = useStored(KEY);
  const timer = useMemo(() => parseTimer(saved), [saved]);
  const tag = toTag(useStored(FOCUS_KEYS.choice));

  const change = useCallback((next: TimerState) => {
    if (next.status === "idle") removeKey(KEY);
    else writeJson(KEY, next);
    if (next.status === "running") scheduleReminder(next.endsAt);
    else cancelReminder();
  }, []);

  useEffect(() => {
    if (timer.status !== "running" || !address) return;
    const title = document.title;
    const tick = () => {
      const left = secondsLeft(timer, Date.now());
      if (left > 0) {
        document.title = `${formatClock(left)} · FocusPet`;
        return;
      }
      clearInterval(interval);
      // Open in two tabs? The first one to get here saves the session.
      const saved = parseTimer(readJson(KEY));
      if (saved.status !== "running" || saved.endsAt !== timer.endsAt) return;
      removeKey(KEY);
      play("complete");
      finishSession(timer.duration, timer.endsAt, tag);
    };
    const interval = setInterval(tick, 500);
    tick();
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
      document.title = title;
    };
  }, [address, finishSession, tag, timer]);

  useWakeLock(timer.status === "running");

  const value = useMemo<FocusTimer>(() => ({
    timer,
    start: (seconds) => { play("start"); change(begin(seconds, Date.now())); },
    pause: () => change(pause(timer, Date.now())),
    resume: () => change(resume(timer, Date.now())),
    stop: () => change({ status: "idle" }),
    finishNow: () => {
      const now = Date.now();
      const seconds = Math.floor(timer.status === "idle" ? 0 : timer.duration - secondsLeft(timer, now));
      change({ status: "idle" });
      if (seconds < MIN_SESSION_SECONDS) return;
      play("complete");
      finishSession(seconds, now, tag);
    },
    tag,
    setTag: rememberTag,
  }), [change, finishSession, tag, timer]);
  return <FocusTimerContext value={value}>{children}</FocusTimerContext>;
}

export function useFocusTimer(): FocusTimer {
  const value = useContext(FocusTimerContext);
  if (!value) throw new Error("useFocusTimer needs a FocusTimerProvider");
  return value;
}
