"use client";

import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Button, buttonClass } from "@/components/ui/Button";
import { toPlayerError } from "@/lib/errors";
import { cancelPairing, onPairingUri, valoraPairingLink } from "@/lib/wallets/valora";
import { useSession } from "@/providers/session";

const SLOW_START_MS = 12_000;

/** Shown inside Valora only, while its connect screen is open. */
export function ValoraConnect({ onBack }: { onBack: () => void }) {
  const { signIn } = useSession();
  const [uri, setUri] = useState<string>();
  const [problem, setProblem] = useState<string>();
  const [round, setRound] = useState(0);

  useEffect(() => {
    let over = false;
    const stopListening = onPairingUri((next) => {
      if (over) return;
      setUri(next);
      // Opens Valora's own connect screen on top of this page.
      window.location.href = valoraPairingLink(next);
    });
    signIn("valora").catch((error) => {
      if (over) return;
      const failure = toPlayerError(error);
      setUri(undefined);
      setProblem(failure.kind === "cancelled" ? "The request was declined in Valora." : failure.message);
    });
    return () => {
      over = true;
      stopListening();
      cancelPairing();
    };
  }, [round, signIn]);

  useEffect(() => {
    if (uri || problem) return;
    const timer = setTimeout(() => setProblem("Valora is taking too long to answer. Check your internet and try again."), SLOW_START_MS);
    return () => clearTimeout(timer);
  }, [problem, uri]);

  const retry = () => {
    cancelPairing();
    setProblem(undefined);
    setUri(undefined);
    setRound((r) => r + 1);
  };

  return (
    <div className="flex flex-col items-center text-center">
      <h1 className="text-2xl font-medium">{problem ? "Not connected yet" : "Approve in Valora"}</h1>
      <p role="status" className="mt-2 max-w-xs text-sm leading-relaxed text-neutral-400 text-balance">
        {problem ?? "Valora asks if FocusPet can connect. Say yes and you're in."}
      </p>
      <div className="mt-6 mb-3 flex w-full max-w-xs flex-col">
        {problem ? (
          <Button onClick={retry}>Try again</Button>
        ) : uri ? (
          <a href={valoraPairingLink(uri)} className={buttonClass("primary")}>Show the request again</a>
        ) : (
          <Button loading>Getting ready</Button>
        )}
      </div>
      <Button variant="ghost" size="sm" icon={<ArrowLeft size={15} />} onClick={onBack}>Use another way</Button>
    </div>
  );
}
