"use client";

import { useReadContracts } from "wagmi";
import type { Address, ContractFunctionParameters } from "viem";
import { focusPetAbi } from "@/config/abi/focus-pet";
import { CONTRACT_ADDRESS } from "@/config/contracts";
import { ALL_ITEMS, OUTFITS } from "@/config/items";
import type { Currency } from "@/lib/game/actions";
import type { Listing, Look, Shop, Wardrobe } from "@/lib/game/shop";

const contract = { address: CONTRACT_ADDRESS, abi: focusPetAbi } as const;
type Result = { status: "success" | "failure"; result?: unknown };
const value = <T,>(r: Result | undefined) => (r?.status === "success" ? (r.result as T) : undefined);

/** Prices, stock and discounts. They rarely change, and buying reads them again. */
export function useShop(currency: Currency) {
  return useReadContracts({
    contracts: [
      { ...contract, functionName: "discountBps" },
      { ...contract, functionName: "discountEndTime" },
      { ...contract, functionName: currency === "G$" ? "gPaused" : "usdtPaused" },
      ...ALL_ITEMS.map((item) => ({ ...contract, functionName: "getItem", args: [item.id] })),
    ] as readonly ContractFunctionParameters[],
    query: { staleTime: 5 * 60_000, select: toShop },
  });
}

function toShop(results: readonly Result[]): Shop {
  const [bps, endsAt, paused, ...items] = results;
  const discountBps = value<bigint>(bps);
  return {
    listings: Object.fromEntries(ALL_ITEMS.map((item, i) => [item.id, value<Listing>(items[i])])),
    discount: discountBps ? { bps: discountBps, endsAt: Number(value<bigint>(endsAt) ?? 0n) } : null,
    closed: value<boolean>(paused) ?? false,
  };
}

/** What the player owns and what their pet is wearing. */
export function useWardrobe(player: Address | undefined) {
  return useReadContracts({
    contracts: player && ([
      { ...contract, functionName: "ownedCosmeticIds", args: [player] },
      ...OUTFITS.map((item) => ({ ...contract, functionName: "isCosmeticEquipped", args: [player, item.id] })),
    ] as readonly ContractFunctionParameters[]),
    query: { enabled: !!player, staleTime: 60_000, select: toWardrobe },
  });
}

function toWardrobe([ids, ...equipped]: readonly Result[]): Wardrobe {
  // Oldest first, so when two are on in one slot the newest is the one that shows.
  const owned = value<readonly string[]>(ids) ?? [];
  const look: Look = {};
  for (const id of owned) {
    const i = OUTFITS.findIndex((item) => item.id === id);
    if (i >= 0 && value<boolean>(equipped[i])) look[OUTFITS[i].slot] = OUTFITS[i];
  }
  return { owned: new Set(owned), look };
}
