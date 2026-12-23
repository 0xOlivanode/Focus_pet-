"use client";

import { useReadContracts } from "wagmi";
import type { Address } from "viem";
import { focusPetAbi } from "@/config/abi/focus-pet";
import { CONTRACT_ADDRESS } from "@/config/contracts";
import { joinSeason, toPet, type PastSeason, type Pet, type PetTuple } from "@/lib/game/pet";

const contract = { address: CONTRACT_ADDRESS, abi: focusPetAbi } as const;

export interface PetState {
  /** Null when the player has no pet yet. */
  pet: Pet | null;
  /** The streak they can buy back, or 0. */
  repairableStreak: number;
  /** Set while the pet hasn't done anything in the new season yet. */
  past: PastSeason | null;
}

/** The player's pet. `data` is undefined until it has loaded. */
export function usePet(player: Address | undefined) {
  return useReadContracts({
    contracts: player && [
      { ...contract, functionName: "pets", args: [player] },
      { ...contract, functionName: "getStatus", args: [player] },
      { ...contract, functionName: "seasonStart" },
    ],
    query: {
      enabled: !!player,
      refetchInterval: 60_000,
      refetchOnWindowFocus: true,
      retry: 3,
      select: ([pets, status, season]): PetState => {
        if (pets.status !== "success") throw pets.error;
        // The last two are missing on the contract as it was before the upgrade.
        const [, , best, repairable, calmUntil] = status.status === "success" ? (status.result as readonly bigint[]).map(Number) : [];
        const pet = toPet(pets.result as PetTuple, best, calmUntil);
        if (!pet) return { pet: null, repairableStreak: 0, past: null };
        const seasonStart = season.status === "success" ? Number(season.result) : 0;
        const joined = joinSeason(pet, seasonStart, Math.floor(Date.now() / 1000));
        return { ...joined, repairableStreak: joined.past ? 0 : (repairable ?? 0) };
      },
    },
  });
}
