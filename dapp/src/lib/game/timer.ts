// The focus timer's state. It counts towards a moment on the clock instead of
// counting ticks, so it stays right when the phone sleeps or the page reloads.

export type TimerState =
  | { status: "idle" }
  | { status: "running"; duration: number; endsAt: number }
  | { status: "paused"; duration: number; remaining: number };

/** Seconds. */
export const PRESETS = [30, 10 * 60, 25 * 60, 45 * 60, 60 * 60] as const;
export const DEFAULT_DURATION = 25 * 60;
/** What the slider can pick: every 5 minutes, then every 10 from an hour. */
export const DURATIONS = [30, ...[5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 70, 80, 90, 100, 110, 120].map((m) => m * 60)];

export const begin = (duration: number, now: number): TimerState => ({ status: "running", duration, endsAt: now + duration * 1000 });

export function secondsLeft(timer: TimerState, now: number): number {
  if (timer.status === "running") return Math.max(0, (timer.endsAt - now) / 1000);
  return timer.status === "paused" ? timer.remaining : 0;
}

export function pause(timer: TimerState, now: number): TimerState {
  return timer.status === "running" ? { status: "paused", duration: timer.duration, remaining: secondsLeft(timer, now) } : timer;
}

export function resume(timer: TimerState, now: number): TimerState {
  return timer.status === "paused" ? { status: "running", duration: timer.duration, endsAt: now + timer.remaining * 1000 } : timer;
}

const isDuration = (x: unknown): x is number => typeof x === "number" && x >= 30 && x <= 2 * 60 * 60;

/** Read a saved timer. Also understands what earlier versions of the app saved. */
export function parseTimer(saved: unknown): TimerState {
  const s = saved as { status?: unknown; duration?: unknown; endsAt?: unknown; endTime?: unknown; remaining?: unknown } | null;
  if (!s || !isDuration(s.duration)) return { status: "idle" };
  const endsAt = s.endsAt ?? s.endTime;
  if (s.status === "running" && typeof endsAt === "number") return { status: "running", duration: s.duration, endsAt };
  if (s.status === "paused") {
    const remaining = typeof s.remaining === "number" && s.remaining > 0 && s.remaining <= s.duration ? s.remaining : s.duration;
    return { status: "paused", duration: s.duration, remaining };
  }
  return { status: "idle" };
}
