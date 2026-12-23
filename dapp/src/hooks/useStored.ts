"use client";

import { useMemo, useSyncExternalStore } from "react";
import { storedValue } from "@/lib/storage";

/**
 * A value saved with writeJson, kept up to date. Undefined while the page is still
 * the one the server sent, which can't know it, and null when nothing is saved.
 */
export function useStored(key: string): unknown {
  const text = useSyncExternalStore(storedValue.subscribe, () => storedValue.read(key), () => undefined);
  return useMemo(() => (text === undefined ? undefined : storedValue.parse(text)), [text]);
}
