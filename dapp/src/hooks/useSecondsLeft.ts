"use client";

import { useSyncExternalStore } from "react";
import { secondsLeft, type TimerState } from "@/lib/game/timer";

const CHECK_MS = 200;
const subscribe = (onChange: () => void) => {
  const interval = setInterval(onChange, CHECK_MS);
  return () => clearInterval(interval);
};

/** Whole seconds left on the timer. Redraws only when that number changes. */
export function useSecondsLeft(timer: TimerState): number {
  const read = () => Math.ceil(secondsLeft(timer, Date.now()));
  return useSyncExternalStore(subscribe, read, () => 0);
}
