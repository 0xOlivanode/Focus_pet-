import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { GasStore, Reservation, ReservationResult } from "./store";

/** Backed by the tables and functions in supabase/gas-server.sql. */
export class SupabaseGasStore implements GasStore {
  constructor(private readonly db: SupabaseClient) {}

  async findHash(id: string) {
    const { data, error } = await this.db.from("gas_payments").select("tx_hash").eq("id", id).maybeSingle();
    if (error) throw error;
    return (data?.tx_hash as string | null | undefined) ?? null;
  }

  async reserve(r: Reservation): Promise<ReservationResult> {
    const { data, error } = await this.db.rpc("gas_reserve", {
      p_id: r.id,
      p_kind: r.kind,
      p_player: r.player,
      p_ip: r.ip,
      p_cost: r.cost.toString(),
      p_daily_budget: r.dailyBudget.toString(),
      p_per_player: r.perPlayer,
      p_per_ip: r.perIp,
    });
    if (error) throw error;
    return data as ReservationResult;
  }

  async setHash(id: string, hash: string) {
    const { error } = await this.db.from("gas_payments").update({ tx_hash: hash }).eq("id", id);
    if (error) throw error;
  }

  async cancel(id: string) {
    const { error } = await this.db.from("gas_payments").delete().eq("id", id).is("tx_hash", null);
    if (error) throw error;
  }

  async takeNonce(wallet: string, networkNonce: number) {
    const { data, error } = await this.db.rpc("gas_take_nonce", { p_wallet: wallet, p_network_nonce: networkNonce });
    if (error) throw error;
    return Number(data);
  }

  async returnNonce(wallet: string, nonce: number) {
    const { error } = await this.db.rpc("gas_return_nonce", { p_wallet: wallet, p_nonce: nonce });
    if (error) throw error;
  }
}
