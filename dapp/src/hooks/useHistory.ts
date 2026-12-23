"use client";

import { useQuery } from "@tanstack/react-query";
import type { Address } from "viem";
import type { History } from "@/lib/game/history";

/** What the player has done so far. A minute or so behind the contract. */
export function useHistory(player: Address | undefined) {
  return useQuery({
    queryKey: ["history", player?.toLowerCase()],
    enabled: !!player,
    staleTime: 60_000,
    queryFn: async ({ signal }): Promise<History> => {
      const response = await fetch(`/api/players/${player!.toLowerCase()}`, { signal });
      if (!response.ok) throw new Error(`History: ${response.status}`);
      return response.json();
    },
  });
}
