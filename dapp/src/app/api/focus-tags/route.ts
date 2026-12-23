import { createHmac } from "node:crypto";
import { after, NextResponse, type NextRequest } from "next/server";
import { isAddressEqual, isHash, parseEventLogs, type Hash } from "viem";
import { focusPetAbi } from "@/config/abi/focus-pet";
import { CONTRACT_ADDRESS } from "@/config/contracts";
import { isFocusTag, type FocusTag } from "@/lib/game/focus-tags";
import { celoClient } from "@/server/celo";
import { clientIp, hashIp, isSameOrigin, readBody } from "@/server/http";
import { rateLimit, rateLimitResponse } from "@/server/rate-limit";
import { supabaseAdmin } from "@/server/supabase";

const DAY = 24 * 60 * 60;
const PER_IP_PER_HOUR = 300;

/**
 * Adds a session to the day's total for its kind. The transaction proves that the
 * session happened; who it belongs to is never stored.
 */
async function count(tag: FocusTag, hash: Hash): Promise<void> {
  const receipt = await celoClient.getTransactionReceipt({ hash });
  const sessions = parseEventLogs({ abi: focusPetAbi, eventName: "FocusSessionRecorded", logs: receipt.logs })
    .filter((log) => isAddressEqual(log.address, CONTRACT_ADDRESS));
  if (sessions.length !== 1) return;
  const { timestamp } = await celoClient.getBlock({ blockHash: receipt.blockHash });
  if (Number(timestamp) < Date.now() / 1000 - DAY) return; // the note against counting twice may be gone

  // Kept for two days, so the same session isn't counted twice.
  const key = createHmac("sha256", process.env.SUPABASE_SERVICE_ROLE_KEY ?? "local").update(`tag:${hash}`).digest("hex");
  const { error } = await supabaseAdmin().rpc("count_focus", {
    p_key: key,
    p_day: new Date(Number(timestamp) * 1000).toISOString().slice(0, 10),
    p_tag: tag,
    p_seconds: Number(sessions[0].args.duration),
  });
  if (error) throw error;
}

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  if (!rateLimit(`tags:${hashIp(clientIp(req))}`, PER_IP_PER_HOUR, 60 * 60 * 1000)) return rateLimitResponse();
  const { tag, hash } = ((await readBody(req, 500)) ?? {}) as { tag?: unknown; hash?: unknown };
  if (!isFocusTag(tag) || typeof hash !== "string" || !isHash(hash)) return NextResponse.json({ error: "Invalid" }, { status: 400 });
  // Nobody has to wait for this.
  after(() => count(tag, hash).catch((error) => console.error("[focus-tags]", error)));
  return new NextResponse(null, { status: 202 });
}
