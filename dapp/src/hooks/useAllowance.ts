"use client";

import { erc20Abi, type Address } from "viem";
import { useReadContract } from "wagmi";
import { CONTRACT_ADDRESS, USDT_ADDRESS } from "@/config/contracts";

/** How much USDT the player has let FocusPet take. `data` is undefined until it has loaded. */
export function useUsdtAllowance(player: Address, enabled: boolean) {
  return useReadContract({
    address: USDT_ADDRESS,
    abi: erc20Abi,
    functionName: "allowance",
    args: [player, CONTRACT_ADDRESS],
    query: { enabled, staleTime: 15_000, refetchOnWindowFocus: true },
  });
}
