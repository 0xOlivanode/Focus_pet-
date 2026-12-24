"use client";

import { useCallback, useState } from "react";
import { useAccount } from "wagmi";
import type { EIP1193Provider } from "viem";
import { toPlayerError } from "@/lib/errors";
import { notify } from "@/lib/notify";
import { playerWallet } from "@/lib/wallets/player-wallet";
import { usePlayer } from "@/providers/session";

/** Takes the player to GoodDollar's face check. They come back to the home page. */
export function useFaceCheck() {
  const { address, kind } = usePlayer();
  const { connector } = useAccount();
  const [leaving, setLeaving] = useState(false);

  const start = useCallback(async () => {
    if (!connector) return;
    setLeaving(true);
    try {
      const { faceCheckLink } = await import("@/lib/verification/face-check");
      const provider = (await connector.getProvider()) as EIP1193Provider;
      window.location.assign(await faceCheckLink(playerWallet(kind, address, provider), `${window.location.origin}/app`));
    } catch (error) {
      setLeaving(false);
      notify.problem(toPlayerError(error), "Couldn't open the face check");
    }
  }, [address, connector, kind]);

  return { start, leaving };
}
