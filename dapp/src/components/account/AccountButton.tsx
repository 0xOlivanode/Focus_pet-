"use client";

import { useState } from "react";
import { PetAvatar } from "@/components/pet/PetAvatar";
import { Skeleton } from "@/components/ui/Skeleton";
import { useBalance } from "@/hooks/useBalance";
import { usePet } from "@/hooks/usePet";
import { formatMoneyShort } from "@/lib/format";
import { EGG, stageFor } from "@/lib/game/stages";
import { usePlayer } from "@/providers/session";
import { AccountSheet } from "./AccountSheet";

/** What the player can spend, next to their pet's face. Opens their account. */
export function AccountButton() {
  const { address, currency } = usePlayer();
  const { data: balance, isError } = useBalance(address, currency);
  const { data: petState } = usePet(address);
  const [open, setOpen] = useState(false);
  const pet = petState?.pet;

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label="Your account" aria-haspopup="dialog" className="group flex h-11 items-center gap-2.5 rounded-full border border-line bg-surface pr-1 pl-4 transition hover:border-gold/60 hover:bg-raised active:scale-[0.97]">
        {balance !== undefined ? <span className="font-outfit text-sm font-semibold tabular-nums text-white">{formatMoneyShort(balance, currency)}</span>
          : isError ? <span className="text-sm font-medium text-neutral-300">Account</span>
          : <Skeleton className="h-4 w-12 rounded-md" />}
        <PetAvatar stage={pet ? stageFor(pet.xp) : EGG} className="size-9 transition-transform duration-300 group-hover:scale-105" />
      </button>
      <AccountSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}
