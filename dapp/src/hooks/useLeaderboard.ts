"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { Leaderboard, Period } from "@/lib/game/leaderboard";

export function useLeaderboard(period: Period) {
  return useQuery({
    queryKey: ["leaderboard", period],
    staleTime: 60_000,
    refetchInterval: 2 * 60_000,
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }): Promise<Leaderboard> => {
      const response = await fetch(`/api/leaderboard?period=${period}`, { signal });
      if (!response.ok) throw new Error(`Leaderboard: ${response.status}`);
      return response.json();
    },
  });
}
