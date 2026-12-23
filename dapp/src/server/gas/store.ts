// What the gas server remembers between requests: what it paid for, how much it
// has spent today, and the next transaction number of its wallet.

/**
 * Each kind has its own limits and budget. New players are counted apart, so a
 * flood of made-up accounts can't use up what real players need.
 */
export type PaymentKind = "relay" | "join";

export interface Reservation {
  /** Same id, same payment: a repeat never pays twice. */
  id: string;
  kind: PaymentKind;
  player: string;
  /** A keyed hash, never the address itself. */
  ip: string;
  /** In wei of CELO. */
  cost: bigint;
  dailyBudget: bigint;
  perPlayer: number;
  perIp: number;
}

export type ReservationResult =
  | { status: "reserved" }
  | { status: "duplicate"; hash: string | null }
  | { status: "limited" }
  | { status: "over-budget" };

export interface GasStore {
  /** The transaction already sent for this id, if any. */
  findHash(id: string): Promise<string | null>;
  /** Checks every limit and records the payment, in one step. */
  reserve(reservation: Reservation): Promise<ReservationResult>;
  setHash(id: string, hash: string): Promise<void>;
  /** Forget a reservation whose transaction was never sent. */
  cancel(id: string): Promise<void>;
  /** The next transaction number to use, given what the network says. */
  takeNonce(wallet: string, networkNonce: number): Promise<number>;
  /** Give back a number that wasn't used. */
  returnNonce(wallet: string, nonce: number): Promise<void>;
}
