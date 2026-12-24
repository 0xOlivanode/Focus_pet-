"use client";

import { useQuery } from "@tanstack/react-query";
import { usePublicClient } from "wagmi";
import type { PublicClient } from "viem";
import { DAILY_CLAIM_QUERY, nextClaimAt, readDailyClaim } from "@/lib/daily-claim";
import { useSession } from "@/providers/session";
import { useVerification } from "./useVerification";

/** Give the network a moment to start the new day. */
const AFTER_NEW_DAY_MS = 15_000;

/** Whether today's G$ is waiting. MiniPay plays in dollars, so it never asks. */
export function useDailyClaim() {
  const { player } = useSession();
  const { allowed } = useVerification();
  const client = usePublicClient() as PublicClient;
  return useQuery({
    queryKey: [DAILY_CLAIM_QUERY, player?.address],
    queryFn: () => readDailyClaim(client, player!.address),
    enabled: !!player && player.kind !== "minipay" && allowed,
    staleTime: 60_000,
    refetchOnWindowFocus: true,
    // Once more, when the next one is ready.
    refetchInterval: () => nextClaimAt(Date.now() / 1000) * 1000 - Date.now() + AFTER_NEW_DAY_MS,
  });
}
