"use client";

import { ArrowLeft } from "lucide-react";
import { Button, buttonClass } from "@/components/ui/Button";
import { usePairing } from "@/hooks/usePairing";
import { valoraPairingLink } from "@/lib/wallets/valora";

/** Opens Valora's own connect screen on top of this page. */
const openValora = (uri: string) => { window.location.href = valoraPairingLink(uri); };

/** Shown inside Valora only, while its connect screen is open. */
export function ValoraConnect({ onBack }: { onBack: () => void }) {
  const { uri, problem, retry } = usePairing("valora", "Valora", openValora);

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
