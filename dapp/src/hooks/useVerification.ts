"use client";

import { useEffect } from "react";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { usePublicClient } from "wagmi";
import type { Address, PublicClient } from "viem";
import { readJson, writeJson } from "@/lib/storage";
import { readIdentity, type Identity } from "@/lib/verification/identity";
import { needsVerification } from "@/lib/wallets/types";
import { useSession } from "@/providers/session";

const REMEMBERED = "focuspet.verified";
const DAY = 24 * 60 * 60;

/** The last good answer, so a verified player isn't kept waiting on each visit. It is checked again right away. */
function remembered(player: Address): Identity | undefined {
  const saved = readJson(REMEMBERED) as { player?: unknown; until?: unknown } | null;
  if (saved?.player !== player || typeof saved.until !== "number" || saved.until * 1000 <= Date.now()) return undefined;
  return { state: "verified", until: null, linked: false };
}

/** Asked by the screens, and once more before every action. */
export const identityQuery = (client: PublicClient, player: Address) =>
  queryOptions({
    queryKey: ["identity", player],
    queryFn: () => readIdentity(client, player),
    staleTime: 5 * 60_000,
  });

export interface Verification {
  /** May this player play? */
  allowed: boolean;
  status: "allowed" | "refused" | "checking" | "failed";
  identity: Identity | undefined;
  checkAgain: () => Promise<Identity | undefined>;
  checking: boolean;
}

export function useVerification({ every }: { every?: number } = {}): Verification {
  const { player } = useSession();
  const client = usePublicClient() as PublicClient;
  const needed = !!player && needsVerification(player.kind);
  const address = player?.address;

  const { data, isError, isFetching, refetch } = useQuery({
    ...identityQuery(client, address!),
    enabled: needed,
    initialData: () => (needed && address ? remembered(address) : undefined),
    initialDataUpdatedAt: 0,
    refetchInterval: every ?? false,
    refetchOnWindowFocus: true,
  });

  useEffect(() => {
    if (!address || !data) return;
    if (data.state !== "verified") writeJson(REMEMBERED, null);
    else if (data.until !== null) writeJson(REMEMBERED, { player: address, until: Math.min(data.until, Math.floor(Date.now() / 1000) + DAY) });
  }, [address, data]);

  const status = !player ? "checking" : !needed || data?.state === "verified" ? "allowed" : data ? "refused" : isError ? "failed" : "checking";
  return { status, allowed: status === "allowed", identity: data, checkAgain: async () => (await refetch()).data, checking: isFetching };
}
