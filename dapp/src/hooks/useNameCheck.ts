"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { usePublicClient } from "wagmi";
import type { Address, PublicClient } from "viem";
import { focusPetAbi } from "@/config/abi/focus-pet";
import { CONTRACT_ADDRESS } from "@/config/contracts";
import { canTakeName, isValidUsername } from "@/lib/game/names";

export type NameState = "empty" | "invalid" | "checking" | "free" | "taken" | "unknown";

const TYPING_MS = 350;

async function readFree(client: PublicClient, name: string, player: Address): Promise<boolean> {
  const contract = { address: CONTRACT_ADDRESS, abi: focusPetAbi } as const;
  // A name also reserves its small letters, but some old ones only have their own spelling.
  const spellings = [...new Set([name, name.toLowerCase()])];
  const [seasonStart, ...holders] = await Promise.all([
    client.readContract({ ...contract, functionName: "seasonStart" }),
    ...spellings.map((spelling) => client.readContract({ ...contract, functionName: "usernameToAddress", args: [spelling] })),
  ]);
  const now = Math.floor(Date.now() / 1000);
  const answers = await Promise.all(holders.map(async (address) => {
    if (canTakeName({ address, birthTime: Infinity, lastInteraction: 0 }, player, 0, now)) return true;
    const [, , lastInteraction, birthTime] = await client.readContract({ ...contract, functionName: "pets", args: [address] });
    return canTakeName({ address, birthTime: Number(birthTime), lastInteraction: Number(lastInteraction) }, player, Number(seasonStart), now);
  }));
  return answers.every(Boolean);
}

/** Whether a username can be had. "unknown" when the network didn't answer; saving still checks. */
export function useNameCheck(name: string, player: Address): NameState {
  const client = usePublicClient() as PublicClient;
  const [settled, setSettled] = useState(name);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(name), TYPING_MS);
    return () => clearTimeout(timer);
  }, [name]);

  const valid = isValidUsername(name);
  const { data: free, isError } = useQuery({
    queryKey: ["name-free", settled, player],
    queryFn: () => readFree(client, settled, player),
    enabled: valid && settled === name,
    staleTime: 10_000,
  });
  if (!name) return "empty";
  if (!valid) return "invalid";
  if (isError) return "unknown";
  if (settled !== name || free === undefined) return "checking";
  return free ? "free" : "taken";
}
