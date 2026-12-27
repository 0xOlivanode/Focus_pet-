"use client";

// Everything a player can do in the game. Each action reports its own success
// or failure to the player, so screens only have to call it.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { usePublicClient } from "wagmi";
import type { PublicClient, TransactionReceipt } from "viem";
import { EvolutionScreen } from "@/components/pet/EvolutionScreen";
import { RewardSheet } from "@/components/RewardSheet";
import { ItemPicture } from "@/components/shop/ItemPicture";
import { isOutfit, type Outfit, type ShopItem } from "@/config/items";
import { usePet } from "@/hooks/usePet";
import { useWardrobe } from "@/hooks/useShop";
import { useStored } from "@/hooks/useStored";
import { useVerification } from "@/hooks/useVerification";
import { DAILY_CLAIM_QUERY } from "@/lib/daily-claim";
import { NEEDS_TAP, type PlayerError } from "@/lib/errors";
import { formatMoney } from "@/lib/format";
import type { Purchase } from "@/lib/game/actions";
import { claimDailyG } from "@/lib/game/claim-daily";
import { countFocus, type FocusTag } from "@/lib/game/focus-tags";
import {
  addUnsavedSession, adoptOldSession, isTooOld, markSessionSent, OUTBOX_KEY, removeUnsavedSession, unsavedSessions, type PendingSession,
} from "@/lib/game/outbox";
import { readReward, type Reward } from "@/lib/game/reward";
import { allowUsdt, isSilent, revokeAllDevices, submitFreeAction, submitPurchase, type SubmitContext, whileTapCounts } from "@/lib/game/submit";
import { notify } from "@/lib/notify";
import { findReferrer, saveInviter } from "@/lib/referral";
import { registerPlayer } from "@/lib/register";
import { play, prepareSounds } from "@/lib/sound";
import { oldFunctionsOnly, oneRequestPerTap } from "@/lib/wallets/types";
import { useSession } from "./session";
import { useTasks } from "./tasks";

interface Game {
  hatch: () => Promise<boolean>;
  saveNames: (username: string, petName: string) => Promise<PlayerError | null>;
  /** Put an outfit on in place of the one in its slot, or take it off. */
  wear: (item: Outfit, on: boolean) => Promise<boolean>;
  /** Take an outfit the pet has earned. */
  claim: (item: Outfit) => Promise<boolean>;
  /** Take today's free G$ from GoodDollar. */
  claimDaily: () => Promise<boolean>;
  /** Paying in USDT takes two steps, each from its own tap: allow the payment, then buy. */
  allow: (item: ShopItem, price: bigint) => Promise<PlayerError | null>;
  buy: (item: ShopItem, purchase: Purchase) => Promise<PlayerError | null>;
  signOutDevices: () => Promise<boolean>;
  /** A focus session is over: keep it safe, then save it. */
  finishSession: (seconds: number, finishedAt: number, tag: FocusTag | null) => void;
  /** The result of a session is on the screen. */
  rewardOpen: boolean;
  /** Sessions still waiting to be saved. */
  unsaved: PendingSession[];
  saveUnsaved: () => Promise<void>;
}

const GameContext = createContext<Game | null>(null);

/** Another node may answer the next read, a moment behind the one we asked. */
const REFRESH_AGAIN_MS = 3_000;
/** A transaction nobody has seen after this long isn't coming. */
const GIVE_UP_ON_SENT_MS = 10 * 60 * 1000;
/** Clocks differ a little, so "that time was already used" can be a matter of seconds. */
const CLOCK_SLACK_MS = 10 * 60 * 1000;

/** For errors a screen shows itself. Changing your mind isn't one. */
function failed(error: PlayerError): PlayerError {
  if (error.kind !== "cancelled") play("error");
  return error;
}

const NO_LOOK = {};
const GAME_QUERIES = ["readContract", "readContracts", "history", DAILY_CLAIM_QUERY];

export function GameProvider({ children }: { children: ReactNode }) {
  const { player } = useSession();
  const address = player?.address;
  const { run } = useTasks();
  const { allowed } = useVerification();
  const client = usePublicClient() as PublicClient;
  const queryClient = useQueryClient();
  const { data: petState } = usePet(address);
  const { data: wardrobe } = useWardrobe(address);
  const outbox = useStored(OUTBOX_KEY);
  const unsaved = useMemo(() => (address ? unsavedSessions(address, outbox) : []), [address, outbox]);
  const [reward, setReward] = useState<Reward | null>(null);
  const [evolving, setEvolving] = useState(false);

  const refresh = useCallback(() => {
    const again = () => queryClient.invalidateQueries({ predicate: (q) => GAME_QUERIES.includes(String(q.queryKey[0])) });
    setTimeout(again, REFRESH_AGAIN_MS);
    return again();
  }, [queryClient]);

  // ── Sessions ────────────────────────────────────────────────────────────────

  /** How a session sent earlier turned out, for when the app closed too soon to see. */
  const checkSent = useCallback(async (session: PendingSession): Promise<TransactionReceipt | "waiting" | null> => {
    if (!session.sent || !player) return null;
    const receipt = await whileTapCounts(player, client.getTransactionReceipt({ hash: session.sent.hash }).catch(() => null), null, 1_500);
    if (receipt) return receipt.status === "success" ? receipt : null;
    return Date.now() - session.sent.at < GIVE_UP_ON_SENT_MS ? "waiting" : null;
  }, [client, player]);

  const xp = useRef(0);
  useEffect(() => { xp.current = petState?.pet?.xp ?? 0; }, [petState]);

  const saveSession = useCallback(async (session: PendingSession): Promise<boolean> => {
    const earlier = await checkSent(session);
    if (earlier === "waiting") {
      notify.info("Still saving your session", { body: "The network is a little slow. Nothing is lost.", id: "session" });
      return false;
    }
    const outcome = earlier
      ? { ok: true as const, value: earlier }
      : await run("session", (context) => submitFreeAction(context, { type: "session", seconds: session.seconds }), {
          onSent: (hash) => markSessionSent(session.id, hash),
        });

    if (!outcome.ok) {
      const { error } = outcome;
      if (error.code === "SessionOverlapsAnother" && Date.now() - session.finishedAt > CLOCK_SLACK_MS) {
        removeUnsavedSession(session.id);
        notify.info("Already counted", { body: "That focus time was saved before.", id: "session" });
      } else if (error.kind === "cancelled" || error.code === NEEDS_TAP) {
        notify.info("Session not saved yet", { body: "It's safe on this device. Save it when you're ready.", id: "session" });
      } else {
        notify.problem(error, "Couldn't save your session", { body: `${error.message} It's safe on this device.`, id: "session" });
      }
      return false;
    }

    removeUnsavedSession(session.id);
    const earned = readReward(outcome.value, session.player, xp.current);
    if (session.tag) countFocus(session.tag, session.seconds, outcome.value.transactionHash);
    if (earned) { setReward(earned); setEvolving(earned.growth !== null); }
    else notify.success("Session saved", { body: "Your pet is growing stronger.", id: "session" });
    void refresh();
    return true;
  }, [checkSent, refresh, run]);

  const saving = useRef(false);
  const saveUnsaved = useCallback(async () => {
    if (!player || saving.current) return;
    saving.current = true;
    try {
      for (const session of unsavedSessions(player.address)) {
        if (!(await saveSession(session)) || oneRequestPerTap(player.kind)) break;
      }
    } finally {
      saving.current = false;
    }
  }, [player, saveSession]);

  const finishSession = useCallback((seconds: number, finishedAt: number, tag: FocusTag | null) => {
    if (!address || isTooOld(finishedAt)) return;
    addUnsavedSession(address, seconds, finishedAt, tag ?? undefined);
    void saveUnsaved();
  }, [address, saveUnsaved]);

  // Pick up what was left behind last time, once the pet is known. Anything that
  // would open the wallet waits for the player to tap the card on the home page.
  const ready = !!petState?.pet && allowed;
  const latest = useRef(saveUnsaved);
  useEffect(() => { latest.current = saveUnsaved; }, [saveUnsaved]);
  useEffect(() => {
    if (!player || !ready) return;
    adoptOldSession(player.address);
    const saveQuietly = () => {
      if (isSilent(player)) void latest.current();
    };
    saveQuietly();
    window.addEventListener("online", saveQuietly);
    return () => window.removeEventListener("online", saveQuietly);
  }, [player, ready]);

  useEffect(() => prepareSounds(), []);

  useEffect(() => {
    if (!player) return;
    // Both are tried again next visit if they fail.
    saveInviter(player.address).catch(() => {});
    registerPlayer(player.address, player.kind).catch(() => {});
  }, [player]);

  // ── Everything else ─────────────────────────────────────────────────────────

  const hatch = useCallback(async () => {
    if (!player || !address) return false;
    const outcome = await run("hatch", async (context) => {
      // The old way to hatch can't record who invited them.
      const referrer = oldFunctionsOnly(context.wallet.kind) ? undefined : await findReferrer(context.client, address);
      return submitFreeAction(context, { type: "hatch", referrer });
    });
    // Already hatched on another device: just show it.
    const done = outcome.ok || outcome.error.code === "AlreadyHaveAPet" || (oldFunctionsOnly(player.kind) && outcome.error.code === "InvalidSessionLength");
    if (done) {
      play("hatch");
      await refresh();
    } else if (!outcome.ok) {
      notify.problem(outcome.error, "Your egg isn't ready yet");
    }
    return done;
  }, [address, player, refresh, run]);

  const saveNames = useCallback(async (username: string, petName: string) => {
    const outcome = await run("names", (context) => submitFreeAction(context, { type: "names", username, petName }));
    if (!outcome.ok) return failed(outcome.error);
    play("confirm");
    notify.success(`Say hi to ${petName}!`, { body: "Your names are saved." });
    void refresh();
    return null;
  }, [refresh, run]);

  /** Only one item shows in each slot, so the old one comes off when a new one goes on. In MiniPay that is a tap of its own. */
  const swap = useCallback(async (context: SubmitContext, item: Outfit, on: boolean) => {
    const worn = wardrobe?.look[item.slot];
    if (on && worn && worn.id !== item.id && !oneRequestPerTap(context.wallet.kind)) await submitFreeAction(context, { type: "toggle", itemId: worn.id });
    return submitFreeAction(context, { type: "toggle", itemId: item.id });
  }, [wardrobe]);

  const wear = useCallback(async (item: Outfit, on: boolean) => {
    const outcome = await run("outfit", (context) => swap(context, item, on), { itemId: item.id });
    await refresh();
    if (!outcome.ok) {
      notify.problem(outcome.error, "Couldn't change the outfit");
      return false;
    }
    play("tap");
    return true;
  }, [refresh, run, swap]);

  /** New outfits are put on by the contract. If that needs a wallet popup, the newest simply shows. */
  const takeOffOther = useCallback(async (item: Outfit) => {
    const worn = wardrobe?.look[item.slot];
    if (!worn || worn.id === item.id || !player || !isSilent(player)) return;
    await run("outfit", (context) => submitFreeAction(context, { type: "toggle", itemId: worn.id }), { itemId: item.id });
    void refresh();
  }, [player, refresh, run, wardrobe]);

  const claim = useCallback(async (item: Outfit) => {
    const outcome = await run("claim", (context) => submitFreeAction(context, { type: "claim", itemId: item.id }), { itemId: item.id });
    await refresh();
    if (!outcome.ok) {
      notify.problem(outcome.error, `Couldn't get ${item.name}`);
      return false;
    }
    play("confirm");
    notify.success(`${item.name} is yours`, { body: "You earned it. It's on your pet now.", icon: <ItemPicture item={item} /> });
    void takeOffOther(item);
    return true;
  }, [refresh, run, takeOffOther]);

  const claimDaily = useCallback(async () => {
    const outcome = await run("daily", claimDailyG);
    void refresh();
    if (!outcome.ok) {
      notify.problem(outcome.error, "Couldn't claim your G$", { id: "daily" });
      return false;
    }
    if (outcome.value === null) {
      notify.info("Already claimed today", { body: "Come back tomorrow for more.", id: "daily" });
      return true;
    }
    play("confirm");
    notify.success(`${formatMoney(outcome.value, "G$")} is yours`, { body: "Come back tomorrow for more.", id: "daily" });
    return true;
  }, [refresh, run]);

  const allow = useCallback(async (item: ShopItem, price: bigint) => {
    const outcome = await run("allow", (context) => allowUsdt(context, price), { itemId: item.id });
    void refresh();
    return outcome.ok ? null : failed(outcome.error);
  }, [refresh, run]);

  const buy = useCallback(async (item: ShopItem, purchase: Purchase) => {
    const outcome = await run("purchase", (context) => submitPurchase(context, purchase), { itemId: item.id });
    void refresh(); // the price or stock may be why it failed
    if (!outcome.ok) return failed(outcome.error);
    if (isOutfit(item)) void takeOffOther(item);
    play("confirm");
    notify.success(`${item.name} is yours`, { body: item.description, icon: <ItemPicture item={item} /> });
    return null;
  }, [refresh, run, takeOffOther]);

  const signOutDevices = useCallback(async () => {
    const outcome = await run("sign-out-devices", revokeAllDevices);
    if (outcome.ok) notify.success("Other devices are signed out", { body: "Each one has to sign in again." });
    else notify.problem(outcome.error, "Couldn't sign out your devices");
    return outcome.ok;
  }, [run]);

  const game = useMemo<Game>(
    () => ({ hatch, saveNames, wear, claim, claimDaily, allow, buy, signOutDevices, finishSession, rewardOpen: reward !== null, unsaved, saveUnsaved }),
    [hatch, saveNames, wear, claim, claimDaily, allow, buy, signOutDevices, finishSession, reward, unsaved, saveUnsaved],
  );
  return (
    <GameContext value={game}>
      {children}
      {/* A new level gets the whole screen before the numbers do. */}
      <EvolutionScreen growth={evolving ? (reward?.growth ?? null) : null} look={wardrobe?.look ?? NO_LOOK} onDone={() => setEvolving(false)} />
      <RewardSheet reward={evolving ? null : reward} look={wardrobe?.look ?? NO_LOOK} onClose={() => setReward(null)} />
    </GameContext>
  );
}

export function useGame(): Game {
  const game = useContext(GameContext);
  if (!game) throw new Error("useGame needs a GameProvider");
  return game;
}
