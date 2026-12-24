"use client";

import { useMemo } from "react";
import type { Address } from "viem";
import { badgeStates, type BadgeState } from "@/lib/game/badges";
import { isFromBeforeRelaunch } from "@/lib/game/pet";
import { writeJson } from "@/lib/storage";
import { useHistory } from "./useHistory";
import { usePet } from "./usePet";
import { useWardrobe } from "./useShop";
import { useStored } from "./useStored";

const keyFor = (player: Address | undefined) => `focuspet.badges.${player?.toLowerCase()}`;

/**
 * Every badge and how far the player is. `fresh` are the ones just earned; call
 * `seen` once they've been celebrated.
 */
export function useBadges(player: Address | undefined): { badges: BadgeState[] | undefined; fresh: BadgeState[]; seen: () => void } {
  const { data: state } = usePet(player);
  const { data: wardrobe } = useWardrobe(player);
  const history = useHistory(player);
  const saved = useStored(keyFor(player));
  const kept = useMemo(() => new Set(Array.isArray(saved) ? saved.filter((x): x is string => typeof x === "string") : []), [saved]);

  // Badges still show when the history can't be loaded, just without its part.
  const ready = state?.pet && wardrobe && !history.isPending;
  const badges = useMemo(() => {
    if (!ready || !state.pet) return undefined;
    return badgeStates({ pet: state.pet, history: history.data, outfits: wardrobe.owned.size, original: isFromBeforeRelaunch(state.pet) }, kept);
  }, [history.data, kept, ready, state, wardrobe]);

  const fresh = useMemo(() => badges?.filter((b) => b.earned && !kept.has(b.badge.id)) ?? [], [badges, kept]);
  const seen = () => {
    if (!player || !badges) return;
    writeJson(keyFor(player), badges.filter((b) => b.earned).map((b) => b.badge.id));
  };
  return { badges, fresh, seen };
}
