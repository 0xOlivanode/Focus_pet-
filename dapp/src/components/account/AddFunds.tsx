"use client";

import { Check, Copy } from "lucide-react";
import { Button, buttonClass } from "@/components/ui/Button";
import { QrCode } from "@/components/ui/QrCode";
import { Skeleton } from "@/components/ui/Skeleton";
import { useDailyClaim } from "@/hooks/useDailyClaim";
import { useNow } from "@/hooks/useNow";
import { nextClaimAt } from "@/lib/daily-claim";
import { formatDuration, formatMoney } from "@/lib/format";
import { copyText } from "@/lib/notify";
import { ADD_CASH_URL } from "@/lib/wallets/minipay";
import { isMagicKind } from "@/lib/wallets/types";
import { useGame } from "@/providers/game";
import { usePlayer } from "@/providers/session";
import { useTasks } from "@/providers/tasks";

/** Today's free G$, claimed without leaving the app. */
function DailyG() {
  const { data, isError, isFetching, refetch } = useDailyClaim();
  const { claimDaily } = useGame();
  const { task } = useTasks();
  const now = useNow();

  if (!data && isError) {
    return (
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-neutral-400">Couldn&apos;t check your daily G$.</p>
        <Button size="sm" variant="secondary" loading={isFetching} onClick={() => void refetch()}>Try again</Button>
      </div>
    );
  }
  return (
    <div className="flex min-h-12 items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-sm text-neutral-400">Your daily G$</p>
        {!data ? <Skeleton className="mt-1 h-6 w-28" />
          : data.ready > 0n ? <p className="font-outfit text-xl font-semibold tabular-nums">{formatMoney(data.ready, "G$")}</p>
          : <p className="font-semibold">More in {formatDuration(nextClaimAt(now) - now)}</p>}
      </div>
      {data && (data.ready > 0n
        ? <Button size="sm" loading={task?.name === "daily"} onClick={() => void claimDaily()}>Claim</Button>
        : <span className="inline-flex shrink-0 items-center gap-1.5 text-sm text-gold-light"><Check size={15} strokeWidth={2.5} /> Claimed</span>)}
    </div>
  );
}

/** How this player can top up, for the wallet they use. */
export function AddFunds() {
  const { address, kind } = usePlayer();
  if (kind === "minipay") return <a href={ADD_CASH_URL} className={buttonClass("secondary", "md", "w-full")}>Add cash</a>;
  return (
    <div className="rounded-2xl bg-raised p-4">
      <DailyG />
      <p className="mt-2 text-sm leading-relaxed text-neutral-400">
        Free from GoodDollar, once a day.
        {kind === "valora" && " Keep a little CELO or a few cents in dollars too: Valora uses it for network fees."}
        {(kind === "browser" || kind === "phone") && " Keep a little CELO in your wallet too, for network fees."}
      </p>
      {isMagicKind(kind) && (
        <div className="mt-4 border-t border-line pt-4">
          <p className="text-sm text-neutral-400">Have G$ somewhere else? Send it to this address on Celo.</p>
          <div className="mt-3 flex items-center gap-4">
            <div className="size-24 shrink-0 rounded-xl bg-white p-2"><QrCode value={address} label="Your address as a QR code" /></div>
            <div className="min-w-0">
              <p className="text-xs leading-relaxed break-all text-neutral-300">{address}</p>
              <Button size="sm" variant="secondary" className="mt-2" icon={<Copy size={14} />} onClick={() => copyText(address, "Address copied")}>Copy address</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
