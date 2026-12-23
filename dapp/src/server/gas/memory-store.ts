import type { GasStore, Reservation, ReservationResult } from "./store";

const DAY_MS = 24 * 60 * 60 * 1000;
const NONCE_MEMORY_MS = 20_000;

/** For local development and tests. It forgets everything when the server stops. */
export class MemoryGasStore implements GasStore {
  private rows = new Map<string, Reservation & { at: number; hash: string | null }>();
  private nonces = new Map<string, { next: number; at: number }>();

  async findHash(id: string) {
    return this.rows.get(id)?.hash ?? null;
  }

  async reserve(r: Reservation): Promise<ReservationResult> {
    const existing = this.rows.get(r.id);
    if (existing) return { status: "duplicate", hash: existing.hash };
    const today = [...this.rows.values()].filter((x) => x.kind === r.kind && Date.now() - x.at < DAY_MS);
    if (today.filter((x) => x.player === r.player).length >= r.perPlayer) return { status: "limited" };
    if (today.filter((x) => x.ip === r.ip).length >= r.perIp) return { status: "limited" };
    if (today.reduce((sum, x) => sum + x.cost, 0n) + r.cost > r.dailyBudget) return { status: "over-budget" };
    this.rows.set(r.id, { ...r, at: Date.now(), hash: null });
    return { status: "reserved" };
  }

  async setHash(id: string, hash: string) {
    const row = this.rows.get(id);
    if (row) row.hash = hash;
  }

  async cancel(id: string) {
    this.rows.delete(id);
  }

  async takeNonce(wallet: string, networkNonce: number) {
    const known = this.nonces.get(wallet);
    const fresh = known && Date.now() - known.at < NONCE_MEMORY_MS;
    const nonce = fresh ? Math.max(known.next, networkNonce) : networkNonce;
    this.nonces.set(wallet, { next: nonce + 1, at: Date.now() });
    return nonce;
  }

  async returnNonce(wallet: string, nonce: number) {
    const known = this.nonces.get(wallet);
    if (known?.next === nonce + 1) known.next = nonce;
  }
}
