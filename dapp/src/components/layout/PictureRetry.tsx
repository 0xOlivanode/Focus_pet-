"use client";

import { useEffect } from "react";
import { retryUrl } from "@/lib/pictures";

/** After this long, each. A phone changing networks is usually back by the last one. */
const WAITS_MS = [800, 3_000, 9_000];

/**
 * Browsers never ask twice for a picture that failed to load. On a phone's
 * connection that leaves holes, so every picture of ours gets a few more tries.
 */
export function PictureRetry() {
  useEffect(() => {
    const tries = new WeakMap<HTMLImageElement, number>();
    const timers = new Set<ReturnType<typeof setTimeout>>();

    const retry = (img: HTMLImageElement) => {
      const count = tries.get(img) ?? 0;
      const failed = img.src;
      const next = retryUrl(failed, count + 1, window.location.origin);
      if (!next || count >= WAITS_MS.length) return;
      tries.set(img, count + 1);
      const timer = setTimeout(() => {
        timers.delete(timer);
        if (img.isConnected && img.src === failed) img.src = next; // it may show something else by now
      }, WAITS_MS[count]);
      timers.add(timer);
    };

    const onError = (event: Event) => {
      if (event.target instanceof HTMLImageElement) retry(event.target);
    };
    // Picture errors don't bubble, but they can be caught on the way down.
    document.addEventListener("error", onError, true);
    // Some may have failed before this code was here.
    for (const img of document.images) if (img.src && img.complete && img.naturalWidth === 0) retry(img);
    return () => {
      document.removeEventListener("error", onError, true);
      timers.forEach(clearTimeout);
    };
  }, []);
  return null;
}
