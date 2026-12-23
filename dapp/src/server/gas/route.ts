import "server-only";
import { after, NextResponse, type NextRequest } from "next/server";
import type { Hash } from "viem";
import { rateLimit } from "@/server/rate-limit";
import { clientIp, hashIp, isSameOrigin, readBody } from "@/server/http";
import { gasContext } from ".";
import { GasError } from "./errors";
import type { GasContext } from "./relay";

type Job = (context: GasContext, body: unknown, ip: string) => Promise<Hash | null>;

/** Stops floods before they reach the network or the database. */
const PER_IP_PER_MINUTE = 120;

/** Everything around paying for a request: checks, errors and the reply. */
export function gasRoute(name: string, job: Job) {
  return async function POST(req: NextRequest): Promise<NextResponse> {
    try {
      if (!isSameOrigin(req)) throw new GasError("INVALID_REQUEST", "wrong origin");
      const ip = hashIp(clientIp(req));
      if (!rateLimit(`gas:${ip}`, PER_IP_PER_MINUTE, 60_000)) throw new GasError("LIMIT_REACHED");
      const context = gasContext();
      const hash = await job(context, await readBody(req), ip);
      after(() => context.wallet.warnIfLow().catch(() => {}));
      return NextResponse.json({ hash });
    } catch (error) {
      const known = error instanceof GasError ? error : new GasError("UNAVAILABLE");
      if (!(error instanceof GasError)) console.error(`[gas/${name}]`, error);
      return NextResponse.json({ code: known.code, reason: known.reason }, { status: known.status });
    }
  };
}
