// What a saved session earned, read from the contract's own event.
import { isAddressEqual, parseEventLogs, type Address, type TransactionReceipt } from "viem";
import { focusPetAbi } from "@/config/abi/focus-pet";
import { stageFor, type Stage } from "./stages";

export interface Evolution {
  from: Stage;
  to: Stage;
}

export interface Reward {
  seconds: number;
  xp: number;
  streak: number;
  health: number;
  /** The pet's XP after this session. */
  totalXp: number;
  /** Set when the session took the pet to a new level. */
  growth: Evolution | null;
}

export function readReward(receipt: TransactionReceipt, player: Address, xpBefore: number): Reward | null {
  const events = parseEventLogs({ abi: focusPetAbi, eventName: "FocusSessionRecorded", logs: receipt.logs });
  const saved = events.find((event) => isAddressEqual(event.args.owner, player));
  if (!saved) return null;
  const xp = Number(saved.args.xpEarned);
  const [from, to] = [stageFor(xpBefore), stageFor(xpBefore + xp)];
  return {
    seconds: Number(saved.args.duration),
    xp,
    streak: Number(saved.args.streak),
    health: Number(saved.args.newHealth),
    totalXp: xpBefore + xp,
    growth: to.level > from.level ? { from, to } : null,
  };
}
