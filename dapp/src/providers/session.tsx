"use client";

// Who is playing and with which wallet. MiniPay players are connected without
// asking. Everyone else signs in once and is remembered.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAccount, useConfig } from "wagmi";
import { connect, disconnect, reconnect } from "wagmi/actions";
import type { Address } from "viem";
import { celo } from "viem/chains";
import { FORWARDER_ADDRESS, GASLESS } from "@/config/env";
import type { Currency } from "@/lib/game/actions";
import { forgetDeviceKey } from "@/lib/gasless/device-key";
import { waitForBrowserWallet } from "@/lib/wallets/browser-wallets";
import { detectMiniPay } from "@/lib/wallets/minipay";
import { rememberSignIn, signedInWith } from "@/lib/wallets/session-hint";
import { isWalletKind, type WalletKind } from "@/lib/wallets/types";

export interface Player {
  address: Address;
  kind: WalletKind;
  /** MiniPay players pay in dollars, everyone else in GoodDollars. */
  currency: Currency;
}

interface Session {
  /** "failed" only happens in MiniPay: its wallet didn't answer. */
  status: "starting" | "signed-out" | "signed-in" | "failed";
  player: Player | null;
  inMiniPay: boolean;
  signIn: (kind: WalletKind) => Promise<void>;
  signOut: () => Promise<void>;
  /** Try to connect to MiniPay again. */
  retry: () => void;
}

const SessionContext = createContext<Session | null>(null);

const RESTORE_LIMIT_MS = 10_000;
const MINIPAY_TRIES = 4;
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function SessionProvider({ children }: { children: ReactNode }) {
  const config = useConfig();
  const queryClient = useQueryClient();
  const account = useAccount();
  const [phase, setPhase] = useState<Exclude<Session["status"], "signed-in">>("starting");
  const [inMiniPay, setInMiniPay] = useState(false);

  const connectorFor = useCallback((kind: WalletKind) => config.connectors.find((c) => c.id === kind)!, [config]);

  const signIn = useCallback(async (kind: WalletKind) => {
    // A browser wallet may be on another network, so ask it for Celo.
    await connect(config, { connector: connectorFor(kind), ...(kind === "browser" && { chainId: celo.id }) });
    rememberSignIn(kind);
  }, [config, connectorFor]);

  const start = useCallback(async () => {
    if (await detectMiniPay()) {
      setInMiniPay(true);
      // The wallet can be slow to answer right after MiniPay opens a page.
      for (let attempt = 1; attempt <= MINIPAY_TRIES; attempt++) {
        try {
          await connect(config, { connector: connectorFor("minipay") });
          break;
        } catch (error) {
          console.warn("[FocusPet] MiniPay connection", attempt, error);
          await wait(attempt * 600);
        }
      }
      setPhase("failed"); // only shown when it isn't connected
      return;
    }
    const kind = GASLESS ? signedInWith() : null;
    if (kind) {
      if (kind === "browser") await waitForBrowserWallet();
      const restoring = reconnect(config, { connectors: [connectorFor(kind)] }).catch(() => {});
      // If it takes longer, the player can sign in again, or it may still finish.
      await Promise.race([restoring, wait(RESTORE_LIMIT_MS)]);
    }
    setPhase("signed-out");
  }, [config, connectorFor]);

  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void start();
  }, [start]);

  const player = useMemo<Player | null>(() => {
    const kind = account.connector?.id;
    if (!account.address || !isWalletKind(kind)) return null;
    return { address: account.address, kind, currency: kind === "minipay" ? "USDT" : "G$" };
  }, [account.address, account.connector?.id]);

  // Signed out from the wallet's side: don't wait for that session next time.
  const wasSignedIn = useRef(false);
  useEffect(() => {
    if (wasSignedIn.current && !player) {
      rememberSignIn(null);
      queryClient.clear();
    }
    wasSignedIn.current = player !== null;
  }, [player, queryClient]);

  const signOut = useCallback(async () => {
    const address = account.address;
    await disconnect(config);
    // Someone else may use this browser next.
    if (address && FORWARDER_ADDRESS) forgetDeviceKey(FORWARDER_ADDRESS, address);
  }, [account.address, config]);

  const retry = useCallback(() => {
    setPhase("starting");
    void start();
  }, [start]);

  const session = useMemo<Session>(
    () => ({ status: player ? "signed-in" : phase, player, inMiniPay, signIn, signOut, retry }),
    [player, phase, inMiniPay, signIn, signOut, retry],
  );
  return <SessionContext value={session}>{children}</SessionContext>;
}

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error("useSession needs a SessionProvider");
  return session;
}

/** For screens that are only shown to signed-in players. */
export function usePlayer(): Player {
  const { player } = useSession();
  if (!player) throw new Error("usePlayer needs a signed-in player");
  return player;
}
