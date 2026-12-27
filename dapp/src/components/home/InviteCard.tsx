"use client";

import { Share2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { APP_URL } from "@/config/env";
import { cn } from "@/lib/cn";
import { inviteLink } from "@/lib/referral";
import { share } from "@/lib/share";
import { oldFunctionsOnly } from "@/lib/wallets/types";
import { usePlayer } from "@/providers/session";

export function InviteCard({ className }: { className?: string }) {
  const { address, kind } = usePlayer();
  if (oldFunctionsOnly(kind)) return null; // eggs hatched there can't record who invited them
  return (
    <section className={cn("flex flex-wrap items-center gap-4 rounded-[2rem] border border-line bg-surface p-5 sm:px-7", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- already the right size */}
      <img src="/items/shield-trio.webp" alt="" loading="lazy" className="w-16 shrink-0" />
      <div className="min-w-48 flex-1">
        <h2 className="font-semibold">Bring a friend, both get a shield</h2>
        <p className="mt-0.5 text-sm text-neutral-400">You each get a streak shield when they reach a 3-day streak.</p>
      </div>
      <Button variant="secondary" size="sm" className="max-sm:w-full" icon={<Share2 size={15} />} onClick={() => void share("Focus with me on FocusPet. We both get a streak shield.", inviteLink(APP_URL, address))}>Invite</Button>
    </section>
  );
}
