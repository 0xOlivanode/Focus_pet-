import "server-only";
import { isHex, parseEther, parseGwei, type Address, type Hex } from "viem";
import { FORWARDER_ADDRESS } from "@/config/env";
import { CELO_RPCS } from "@/config/rpc";
import type { PaymentKind } from "./store";

export interface GasConfig {
  privateKey: Hex;
  forwarder: Address;
  rpcUrl: string;
  /** CELO the server may spend on players' actions in 24 hours. */
  dailyGasBudget: bigint;
  /** CELO it may spend on top of that for new players and new devices. */
  dailyJoinBudget: bigint;
}

/** Per 24 hours. One IP can be thousands of people behind a mobile carrier. */
export const LIMITS = {
  relay: { perPlayer: 150, perIp: 3_000 },
  join: { perPlayer: 6, perIp: 60 },
} as const satisfies Record<PaymentKind, { perPlayer: number; perIp: number }>;

/** The most gas one request may use. A first session plus a key approval is about 335,000. */
export const MAX_GAS = 900_000n;
/** Celo's usual price is about 200 gwei. Above this, wait for it to come down. */
export const MAX_FEE_PER_GAS = parseGwei("1500");
/** Warn in the logs when the gas wallet has less than this. */
export const LOW_BALANCE = parseEther("5");

const env = (name: string) => process.env[name]?.trim() || undefined;

/** Null when gas payments are switched off or not set up. */
export function gasConfig(): GasConfig | null {
  if (env("GAS_PAUSED") === "true" || !FORWARDER_ADDRESS) return null;
  const privateKey = env("GAS_WALLET_PRIVATE_KEY");
  if (!privateKey || !isHex(privateKey) || privateKey.length !== 66) return null;
  return {
    privateKey,
    forwarder: FORWARDER_ADDRESS,
    rpcUrl: env("CELO_RPC_URL") ?? CELO_RPCS[0],
    dailyGasBudget: parseEther(env("GAS_DAILY_BUDGET_CELO") ?? "20"),
    dailyJoinBudget: parseEther(env("GAS_DAILY_JOIN_BUDGET_CELO") ?? "10"),
  };
}
