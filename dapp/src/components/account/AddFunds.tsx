"use client";

import { Copy, ExternalLink } from "lucide-react";
import { Button, buttonClass } from "@/components/ui/Button";
import { QrCode } from "@/components/ui/QrCode";
import { copyText } from "@/lib/notify";
import { ADD_CASH_URL } from "@/lib/wallets/minipay";
import { isMagicKind } from "@/lib/wallets/types";
import { usePlayer } from "@/providers/session";

const GOOD_DOLLAR_URL = "https://gooddapp.org";

/** How this player can top up, for the wallet they use. */
export function AddFunds({ showAddress = true }: { showAddress?: boolean }) {
  const { address, kind } = usePlayer();
  if (kind === "minipay") return <a href={ADD_CASH_URL} className={buttonClass("secondary", "md", "w-full")}>Add cash</a>;
  return (
    <div className="rounded-2xl bg-raised p-4">
      <p className="text-sm font-semibold">Get more G$</p>
      <p className="mt-1 text-sm leading-relaxed text-neutral-400">
        Claim free G$ every day on GoodDapp{isMagicKind(kind) ? ", then send it on Celo to your address here." : ". "}
        {kind === "valora" && "Keep a little CELO or a few cents in dollars too: Valora uses it for network fees."}
        {(kind === "browser" || kind === "phone") && "Keep a little CELO in your wallet too, for network fees."}
      </p>
      {showAddress && isMagicKind(kind) && (
        <div className="mt-4 flex items-center gap-4">
          <div className="size-24 shrink-0 rounded-xl bg-white p-2"><QrCode value={address} label="Your address as a QR code" /></div>
          <p className="min-w-0 text-xs leading-relaxed break-all text-neutral-300">{address}</p>
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {isMagicKind(kind) && <Button size="sm" className="flex-1" icon={<Copy size={14} />} onClick={() => copyText(address, "Address copied")}>Copy address</Button>}
        <a href={GOOD_DOLLAR_URL} target="_blank" rel="noreferrer" className={buttonClass(isMagicKind(kind) ? "secondary" : "primary", "sm", "flex-1")}>Claim G$ <ExternalLink size={13} /></a>
      </div>
    </div>
  );
}
