export type GasErrorCode =
  | "INVALID_REQUEST" // not something this server pays for
  | "REJECTED"        // the contract would refuse it; `reason` says why
  | "NOT_VERIFIED"    // the player hasn't passed GoodDollar's face check
  | "LIMIT_REACHED"   // too many requests from this player or network today
  | "UNAVAILABLE";    // switched off, over budget, or the network is having trouble

const STATUS: Record<GasErrorCode, number> = {
  INVALID_REQUEST: 400,
  REJECTED: 422,
  NOT_VERIFIED: 403,
  LIMIT_REACHED: 429,
  UNAVAILABLE: 503,
};

export class GasError extends Error {
  constructor(readonly code: GasErrorCode, readonly reason?: string) {
    super(reason ? `${code}: ${reason}` : code);
    this.name = "GasError";
  }
  get status() {
    return STATUS[this.code];
  }
}
