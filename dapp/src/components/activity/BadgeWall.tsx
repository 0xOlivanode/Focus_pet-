"use client";

import { useState } from "react";
import { Share2 } from "lucide-react";
import { BadgeArt } from "@/components/badges/BadgeArt";
import { Button } from "@/components/ui/Button";
import { Meter } from "@/components/ui/Meter";
import { Sheet } from "@/components/ui/Sheet";
import { APP_URL } from "@/config/env";
import { cn } from "@/lib/cn";
import type { BadgeState } from "@/lib/game/badges";
import { inviteLink } from "@/lib/referral";
import { share } from "@/lib/share";
import { usePlayer } from "@/providers/session";

export function BadgeWall({ badges }: { badges: BadgeState[] }) {
  const { address } = usePlayer();
  const [open, setOpen] = useState<BadgeState | null>(null);
  // Earned first, then the ones closest to being earned.
  const sorted = [...badges].sort((a, b) => b.progress - a.progress);
  return (
    <>
      <ul className="grid grid-cols-3 gap-x-3 gap-y-6 min-[480px]:grid-cols-4 lg:grid-cols-6">
        {sorted.map((state) => (
          <li key={state.badge.id}>
            <button type="button" onClick={() => setOpen(state)} aria-label={`${state.badge.name}, ${state.earned ? "earned" : `${Math.floor(state.progress * 100)}% done`}`} className="group w-full text-center">
              <BadgeArt badge={state.badge} earned={state.earned} className="mx-auto w-[88%] transition-transform duration-300 group-hover:scale-105" />
              <span className={cn("mt-2 block text-[13px] leading-tight font-medium", !state.earned && "text-neutral-500")}>{state.badge.name}</span>
              {!state.earned && state.progress > 0 && <Meter value={state.progress * 100} label={state.badge.name} className="mx-auto mt-2 w-2/3" />}
            </button>
          </li>
        ))}
      </ul>
      <Sheet open={open !== null} onClose={() => setOpen(null)} title={open?.badge.name ?? "Badge"} hideTitle>
        {open && (
          <div className="text-center">
            <BadgeArt badge={open.badge} earned={open.earned} className="mx-auto w-48" />
            <h2 className="mt-4 text-2xl font-semibold">{open.badge.name}</h2>
            <p className="mt-1.5 text-sm text-neutral-400">{open.badge.how}</p>
            {open.earned ? (
              <Button variant="secondary" className="mt-6 w-full" icon={<Share2 size={15} />} onClick={() => void share(`I earned "${open.badge.name}" on FocusPet. ${open.badge.how}.`, inviteLink(APP_URL, address))}>Share</Button>
            ) : (
              <div className="mt-6"><Meter value={open.progress * 100} label="Progress" /><p className="mt-2 text-xs text-neutral-500 tabular-nums">{Math.floor(open.progress * 100)}% of the way there</p></div>
            )}
          </div>
        )}
      </Sheet>
    </>
  );
}
