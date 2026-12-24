// Talks to the gas server (src/server/gas).
import { isHash, type Address, type Hash, type Hex } from "viem";

export type RelayErrorCode = "INVALID_REQUEST" | "REJECTED" | "NOT_VERIFIED" | "LIMIT_REACHED" | "UNAVAILABLE";

export class RelayError extends Error {
  constructor(readonly code: RelayErrorCode, readonly reason?: string) {
    super(reason ? `${code}: ${reason}` : code);
    this.name = "RelayError";
  }
}

const TRIES = 3;
const TIMEOUT_MS = 25_000;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function post(path: string, body: object): Promise<Hash | null> {
  for (let attempt = 1; ; attempt++) {
    let response: Response;
    try {
      response = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      // Asking again is safe: the server never pays for the same request twice.
      if (attempt >= TRIES) throw error;
      await wait(attempt * 700);
      continue;
    }
    const reply = (await response.json().catch(() => null)) as { hash?: string | null; code?: RelayErrorCode; reason?: string } | null;
    if (!response.ok) throw new RelayError(reply?.code ?? "UNAVAILABLE", reply?.reason);
    return reply?.hash && isHash(reply.hash) ? reply.hash : null;
  }
}

/** Have GoodDollar send a player the CELO to claim with. Null when they have enough already. */
export const askForClaimFee = (player: Address): Promise<Hash | null> => post("/api/gas/claim-fee", { player });

/** Have the server send a signed FocusForwarder call and pay for it. */
export async function sendToRelay(data: Hex): Promise<Hash> {
  const hash = await post("/api/gas/relay", { data });
  if (!hash) throw new RelayError("UNAVAILABLE");
  return hash;
}
