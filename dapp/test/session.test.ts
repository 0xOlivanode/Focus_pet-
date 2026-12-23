import { beforeEach, describe, expect, it, vi } from "vitest";
import { addUnsavedSession, isTooOld, markSessionSent, removeUnsavedSession, unsavedSessions } from "@/lib/game/outbox";
import { begin, parseTimer, pause, resume, secondsLeft } from "@/lib/game/timer";

const ME = "0x00000000000000000000000000000000000000Aa";
const OTHER = "0x00000000000000000000000000000000000000bB";

describe("the timer", () => {
  it("follows the clock, not ticks", () => {
    const timer = begin(60, 1_000);
    expect(secondsLeft(timer, 31_000)).toBe(30);
    expect(secondsLeft(timer, 999_000)).toBe(0);
  });
  it("doesn't count while paused", () => {
    const paused = pause(begin(60, 0), 20_000);
    expect(secondsLeft(paused, 500_000)).toBe(40);
    expect(resume(paused, 500_000)).toEqual({ status: "running", duration: 60, endsAt: 540_000 });
  });
  it("survives a reload, and old or broken saves", () => {
    const timer = begin(60, 1_000);
    expect(parseTimer(JSON.parse(JSON.stringify(timer)))).toEqual(timer);
    expect(parseTimer({ status: "running", duration: 60, endTime: 5 })).toEqual({ status: "running", duration: 60, endsAt: 5 });
    for (const bad of [null, "x", {}, { status: "running", duration: 1e9, endsAt: 5 }, { status: "running", duration: 60 }]) expect(parseTimer(bad)).toEqual({ status: "idle" });
  });
});

describe("unsaved sessions", () => {
  beforeEach(() => { vi.useRealTimers(); for (const p of [ME, OTHER] as const) unsavedSessions(p).forEach((s) => removeUnsavedSession(s.id)); });
  it("are kept until they are saved, and only once", () => {
    const now = Date.now();
    const session = addUnsavedSession(ME, 60, now, "study");
    addUnsavedSession(ME, 60, now, "study");
    expect(unsavedSessions(ME)).toEqual([session]);
    markSessionSent(session.id, "0x12");
    expect(unsavedSessions(ME)[0].sent?.hash).toBe("0x12");
    removeUnsavedSession(session.id);
    expect(unsavedSessions(ME)).toEqual([]);
  });
  it("belong to one player", () => {
    addUnsavedSession(ME, 60);
    expect(unsavedSessions(OTHER)).toEqual([]);
    expect(unsavedSessions(ME.toLowerCase() as typeof ME)).toHaveLength(1);
  });
  it("are dropped after a day", () => {
    const old = Date.now() - 24 * 3_600_000;
    addUnsavedSession(ME, 60, old);
    expect(isTooOld(old)).toBe(true);
    expect(unsavedSessions(ME)).toEqual([]);
  });
});
