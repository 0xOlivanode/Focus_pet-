"use client";

import { useReadContract } from "wagmi";
import { erc20Abi, type Address } from "viem";
import { GDOLLAR_ADDRESS, USDT_ADDRESS } from "@/config/contracts";
import type { Currency } from "@/lib/game/actions";

/** What the player can spend. `data` is undefined until it has loaded. */
export function useBalance(player: Address | undefined, currency: Currency) {
  return useReadContract({
    address: currency === "G$" ? GDOLLAR_ADDRESS : USDT_ADDRESS,
    abi: erc20Abi,
    functionName: "balanceOf",
    args: player && [player],
    query: { enabled: !!player, staleTime: 15_000, refetchOnWindowFocus: true },
  });
}
