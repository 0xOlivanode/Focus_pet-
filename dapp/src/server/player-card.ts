import "server-only";
import type { Address } from "viem";
import { focusPetAbi } from "@/config/abi/focus-pet";
import { CONTRACT_ADDRESS } from "@/config/contracts";
import { formatDuration, plural, shortAddress } from "@/lib/format";
import { joinSeason, petLabel, streakNow, toPet, type PetTuple } from "@/lib/game/pet";
import { stageFor, type Stage } from "@/lib/game/stages";
import { celoClient } from "./celo";

export interface PlayerCard {
  owner: string;
  petName: string;
  stage: Stage;
  facts: readonly { label: string; value: string }[];
}

/** What a player's shared page and its preview picture show. Null without a pet. */
export async function playerCard(address: Address): Promise<PlayerCard | null> {
  const contract = { address: CONTRACT_ADDRESS, abi: focusPetAbi } as const;
  const [tuple, season] = await Promise.all([
    celoClient.readContract({ ...contract, functionName: "pets", args: [address] }),
    celoClient.readContract({ ...contract, functionName: "seasonStart" }).catch(() => 0n), // not there before the upgrade
  ]);
  const now = Math.floor(Date.now() / 1000);
  const stored = toPet(tuple as PetTuple);
  if (!stored) return null;
  const { pet } = joinSeason(stored, Number(season), now);
  return {
    owner: pet.username ? `@${pet.username}` : shortAddress(address),
    petName: petLabel(pet) === "Your pet" ? "A FocusPet" : petLabel(pet),
    stage: stageFor(pet.xp),
    facts: [
      { label: "XP", value: pet.xp.toLocaleString("en-US") },
      { label: "Streak", value: plural(streakNow(pet, now), "day") },
      { label: "Focused", value: formatDuration(pet.totalFocusTime) },
    ],
  };
}
