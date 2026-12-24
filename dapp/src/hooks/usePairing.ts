"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toPlayerError } from "@/lib/errors";
import { cancelPairing, onPairingUri } from "@/lib/wallets/walletconnect";
import { useSession } from "@/providers/session";

const SLOW_START_MS = 12_000;

/** Links a wallet app: asks for a code, waits for the wallet to accept, and signs in. */
export function usePairing(kind: "valora" | "phone", name: string, onCode?: (uri: string) => void) {
  const { signIn } = useSession();
  const [uri, setUri] = useState<string>();
  const [problem, setProblem] = useState<string>();
  const [round, setRound] = useState(0);
  const opened = useRef(onCode);
  useEffect(() => { opened.current = onCode; }, [onCode]);

  useEffect(() => {
    let over = false;
    const stopListening = onPairingUri((next) => {
      if (over) return;
      setUri(next);
      opened.current?.(next);
    });
    signIn(kind).catch((error) => {
      if (over) return;
      const failure = toPlayerError(error);
      setUri(undefined);
      setProblem(failure.kind === "cancelled" ? `The request was declined in ${name}.` : failure.message);
    });
    return () => {
      over = true;
      stopListening();
      cancelPairing();
    };
  }, [kind, name, round, signIn]);

  useEffect(() => {
    if (uri || problem) return;
    const timer = setTimeout(() => setProblem("This is taking too long. Check your internet and try again."), SLOW_START_MS);
    return () => clearTimeout(timer);
  }, [problem, uri]);

  const retry = useCallback(() => {
    cancelPairing();
    setProblem(undefined);
    setUri(undefined);
    setRound((r) => r + 1);
  }, []);

  return { uri, problem, retry };
}
