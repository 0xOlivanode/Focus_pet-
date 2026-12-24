import "server-only";
import { supabaseAdmin } from "@/server/supabase";
import { gasConfig } from "./config";
import { GasError } from "./errors";
import { MemoryGasStore } from "./memory-store";
import type { GasContext } from "./relay";
import { SupabaseGasStore } from "./supabase-store";
import { GasWallet } from "./wallet";

let context: GasContext | null = null;

/** Throws UNAVAILABLE when gas payments are switched off or not set up. */
export function gasContext(): GasContext {
  const config = gasConfig();
  if (!config) throw new GasError("UNAVAILABLE", "switched off");
  if (!context || context.config.privateKey !== config.privateKey) {
    // Without the database there is no budget to enforce, so never in production.
    const inMemory = process.env.NODE_ENV !== "production" && process.env.GAS_STORE === "memory";
    const store = inMemory ? new MemoryGasStore() : new SupabaseGasStore(supabaseAdmin());
    context = { config, store, wallet: new GasWallet(config, store) };
  }
  return { ...context, config };
}

export { claimFee } from "./claim-fee";
export { relay } from "./relay";
export { GasError } from "./errors";
