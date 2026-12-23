"use client";

import { useCallback, useEffect, useState } from "react";
import { toPlayerError } from "@/lib/errors";
import { notify } from "@/lib/notify";
import { pushState, turnOffPush, turnOnPush, type PushState } from "@/lib/push";
import { usePlayer } from "@/providers/session";

/** `state` is null until the browser has been asked. */
export function usePush(): { state: PushState | null; busy: boolean; toggle: () => Promise<void> } {
  const { address } = usePlayer();
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { pushState().then(setState, () => setState("unsupported")); }, []);

  const toggle = useCallback(async () => {
    setBusy(true);
    try {
      const next = state === "on" ? await turnOffPush(address) : await turnOnPush(address);
      setState(next);
      if (next === "on") notify.success("Notifications are on", { body: "We'll tell you when a session ends and before your streak does." });
      if (next === "blocked") notify.info("Your browser is blocking notifications", { body: "Allow them for this site in your browser's settings." });
    } catch (error) {
      notify.problem(toPlayerError(error), "Couldn't change notifications");
    } finally {
      setBusy(false);
    }
  }, [address, state]);
  return { state, busy, toggle };
}
