"use client";

import { isMuted, MUTED_KEY, play } from "@/lib/sound";
import { writeJson } from "@/lib/storage";
import { useStored } from "./useStored";

function toggleMuted(): void {
  writeJson(MUTED_KEY, !isMuted());
  play("tap"); // heard only when sounds were just turned on
}

export function useMuted() {
  return { muted: useStored(MUTED_KEY) === true, toggleMuted };
}
