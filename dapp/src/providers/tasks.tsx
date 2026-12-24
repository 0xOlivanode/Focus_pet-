"use client";

// Runs one contract action at a time and shows how it is going: a full screen
// while the player has something to do in their wallet, and only a small pill
// when nothing is asked of them.
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAccount, usePublicClient } from "wagmi";
import type { EIP1193Provider, Hash, PublicClient } from "viem";
import { TaskOverlay } from "@/components/TaskOverlay";
import { identityQuery } from "@/hooks/useVerification";
import { notVerified, PlayerError, toPlayerError } from "@/lib/errors";
import { isSilent, type Stage, type SubmitContext } from "@/lib/game/submit";
import { playerWallet } from "@/lib/wallets/player-wallet";
import { needsVerification } from "@/lib/wallets/types";
import { useSession } from "./session";

export type TaskName = "session" | "hatch" | "names" | "outfit" | "claim" | "daily" | "allow" | "purchase" | "sign-out-devices";

export interface Task {
  name: TaskName;
  stage: Stage;
  /** Nothing to confirm, so no need to cover the screen. */
  quiet: boolean;
  /** The item it is about, if any. */
  itemId?: string;
}

export type Outcome<T> = { ok: true; value: T } | { ok: false; error: PlayerError };

interface RunOptions {
  itemId?: string;
  onSent?: (hash: Hash) => void;
}

interface Tasks {
  task: Task | null;
  run: <T>(name: TaskName, work: (context: SubmitContext) => Promise<T>, options?: RunOptions) => Promise<Outcome<T>>;
}

const TasksContext = createContext<Tasks | null>(null);

const cancelled = () => new PlayerError("cancelled", "Cancelled. Nothing was changed.");
const failed = (error: PlayerError): Outcome<never> => ({ ok: false, error });

/** These always need the wallet, or deserve the whole screen. */
const NEVER_QUIET: readonly TaskName[] = ["hatch", "allow", "purchase", "sign-out-devices"];

export function TasksProvider({ children }: { children: ReactNode }) {
  const { player } = useSession();
  const { connector } = useAccount();
  const client = usePublicClient() as PublicClient;
  const queryClient = useQueryClient();
  const [task, setTask] = useState<Task | null>(null);
  const busy = useRef(false);
  const abandon = useRef<(() => void) | null>(null);

  const run = useCallback<Tasks["run"]>(async (name, work, options = {}) => {
    if (!player || !connector) return failed(new PlayerError("unknown", "Sign in first."));
    if (busy.current) return failed(new PlayerError("busy", "Still finishing the last one. Try again in a moment."));
    busy.current = true;

    const quiet = !NEVER_QUIET.includes(name) && isSilent(player);
    let left = false;
    let sent = false;
    const leaving = new Promise<never>((_, reject) => {
      abandon.current = () => { left = true; reject(cancelled()); };
    });

    setTask({ name, stage: "preparing", quiet, itemId: options.itemId });
    try {
      // Signing out lost devices has to work for everyone.
      if (needsVerification(player.kind) && name !== "sign-out-devices") {
        const { state } = await queryClient.fetchQuery(identityQuery(client, player.address));
        if (state !== "verified") throw notVerified();
      }
      const provider = (await connector.getProvider()) as EIP1193Provider;
      const working = work({
        wallet: playerWallet(player.kind, player.address, provider),
        client,
        onSent: (hash) => { sent = true; options.onSent?.(hash); },
        onStage: (stage) => {
          // The player gave up while the wallet was open: don't send it after all.
          if (left && !sent) throw cancelled();
          if (!left) setTask((t) => t && { ...t, stage });
        },
      });
      return { ok: true, value: await Promise.race([working, leaving]) };
    } catch (error) {
      return failed(toPlayerError(error));
    } finally {
      busy.current = false;
      abandon.current = null;
      setTask(null);
    }
  }, [client, connector, player, queryClient]);

  const tasks = useMemo(() => ({ task, run }), [task, run]);
  return (
    <TasksContext value={tasks}>
      {children}
      <TaskOverlay task={task} wallet={player?.kind ?? null} onCancel={() => abandon.current?.()} />
    </TasksContext>
  );
}

export function useTasks(): Tasks {
  const tasks = useContext(TasksContext);
  if (!tasks) throw new Error("useTasks needs a TasksProvider");
  return tasks;
}
