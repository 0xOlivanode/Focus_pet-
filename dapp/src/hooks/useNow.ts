"use client";

import { useSyncExternalStore } from "react";

const subscribers = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;

function subscribe(onChange: () => void) {
  subscribers.add(onChange);
  timer ??= setInterval(() => subscribers.forEach((notify) => notify()), 1_000);
  return () => {
    subscribers.delete(onChange);
    if (subscribers.size === 0 && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

/**
 * The time in Unix seconds, rounded down to `step`. The screen only redraws when
 * the rounded value changes, so use the biggest step that will do.
 */
export function useNow(step = 60): number {
  const read = () => Math.floor(Date.now() / 1000 / step) * step;
  // 0 while rendering on the server, which can't know the player's clock.
  return useSyncExternalStore(subscribe, read, () => 0);
}
