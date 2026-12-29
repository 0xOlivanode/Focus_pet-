"use client";

import { useState, type ReactNode } from "react";
import { Bell, Copy, LogOut, MonitorSmartphone, Volume2, VolumeX } from "lucide-react";
import { PetAvatar } from "@/components/pet/PetAvatar";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { Skeleton } from "@/components/ui/Skeleton";
import { GASLESS } from "@/config/env";
import { useBalance } from "@/hooks/useBalance";
import { usePet } from "@/hooks/usePet";
import { usePush } from "@/hooks/usePush";
import { useMuted } from "@/hooks/useMuted";
import { toPlayerError } from "@/lib/errors";
import { formatMoney, shortAddress } from "@/lib/format";
import { EGG, stageFor } from "@/lib/game/stages";
import { copyText, notify } from "@/lib/notify";
import { isMagicKind, type WalletKind } from "@/lib/wallets/types";
import { useGame } from "@/providers/game";
import { usePlayer, useSession } from "@/providers/session";
import { AddFunds } from "./AddFunds";

const SIGNED_IN_WITH: Record<WalletKind, string> = { minipay: "MiniPay", valora: "Valora", magic: "email or Google", gooddrops: "GoodDrops", blockslide: "BlockSlide", browser: "your wallet", phone: "your wallet" };

function Row({ icon, title, hint, onClick, busy }: { icon: ReactNode; title: string; hint: string; onClick: () => void; busy?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={busy} className="flex w-full items-center gap-4 rounded-2xl px-3 py-3 text-left transition hover:bg-raised disabled:opacity-50">
      <span className="text-neutral-400">{icon}</span>
      <span><span className="block text-sm font-medium">{title}</span><span className="block text-xs leading-snug text-neutral-500">{hint}</span></span>
    </button>
  );
}

/** Who is playing: the pet, its names and its level. */
function Profile() {
  const { address } = usePlayer();
  const pet = usePet(address).data?.pet;
  const stage = pet ? stageFor(pet.xp) : EGG;
  return (
    <div className="flex items-center gap-4 pr-12">
      <PetAvatar stage={stage} className="size-16" />
      <div className="min-w-0">
        <p className="truncate text-xl font-semibold">{pet?.petName || (pet ? stage.name : "New here")}</p>
        <p className="truncate text-sm text-neutral-400">
          {pet?.username && <>@{pet.username} · </>}
          {pet ? <span className="text-gold-light">Level {stage.level}</span> : "Your egg is waiting"}
        </p>
      </div>
    </div>
  );
}

function Account({ onClose }: { onClose: () => void }) {
  const { address, kind, currency } = usePlayer();
  const { signOut } = useSession();
  const { signOutDevices } = useGame();
  const { muted, toggleMuted } = useMuted();
  const { data: balance, isError, refetch } = useBalance(address, currency);
  const push = usePush();
  const [leaving, setLeaving] = useState(false);

  const leave = async () => {
    setLeaving(true);
    try {
      await signOut();
      onClose();
    } catch (error) {
      notify.problem(toPlayerError(error), "Couldn't sign you out");
    } finally {
      setLeaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <Profile />
      <div className="rounded-2xl bg-linear-to-br from-[#3a2415] to-raised p-5">
        <p className="text-sm text-gold-light">Balance</p>
        {balance !== undefined ? <p className="mt-1 font-outfit text-4xl font-semibold tabular-nums">{formatMoney(balance, currency)}</p>
          : isError ? <button type="button" onClick={() => void refetch()} className="mt-2 min-h-10 text-sm underline underline-offset-4">Couldn&apos;t load it. Try again</button>
          : <Skeleton className="mt-2 h-9 w-36 bg-white/10" />}
        {/* MiniPay's team asked for no wallet address here. */}
        {kind !== "minipay" && (
          <button type="button" onClick={() => copyText(address, "Address copied")} className="mt-3 inline-flex min-h-10 items-center gap-2 text-sm text-neutral-300 transition hover:text-white">
            {shortAddress(address)} <Copy size={13} aria-label="Copy your address" />
          </button>
        )}
      </div>
      <AddFunds />
      <div className="-mx-1">
        <Row icon={muted ? <VolumeX size={18} /> : <Volume2 size={18} />} title={muted ? "Sounds are off" : "Sounds are on"} hint="Taps, rewards and vibration" onClick={toggleMuted} />
        {push.state !== null && push.state !== "unsupported" && <Row icon={<Bell size={18} />} title={push.state === "on" ? "Notifications are on" : "Notifications are off"} hint={push.state === "blocked" ? "Blocked. Allow them in your browser's settings" : "When a session ends, and before a streak does"} busy={push.busy || push.state === "blocked"} onClick={() => void push.toggle()} />}
        {GASLESS && isMagicKind(kind) && <Row icon={<MonitorSmartphone size={18} />} title="Sign out every device" hint="Do this if you lost a phone or used a shared computer" onClick={() => void signOutDevices()} />}
        {/* MiniPay is always signed in. */}
        {kind !== "minipay" && <Row icon={<LogOut size={18} />} title="Sign out" hint={`Signed in with ${SIGNED_IN_WITH[kind]}`} busy={leaving} onClick={() => void leave()} />}
      </div>
      {kind === "minipay" && <Button variant="secondary" onClick={onClose}>Done</Button>}
    </div>
  );
}

export function AccountSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return <Sheet open={open} onClose={onClose} title="Your account" hideTitle><Account onClose={onClose} /></Sheet>;
}
