import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { APP_URL } from "@/config/env";
import { MAX_SESSION_SECONDS } from "@/lib/game/actions";
import { clientIp, hashIp, isSameOrigin, readBody } from "@/server/http";
import { subscriptionSchema } from "@/server/push";
import { rateLimit, rateLimitResponse } from "@/server/rate-limit";

const QSTASH = (process.env.QSTASH_URL ?? "https://qstash.upstash.io").replace(/\/$/, "");
const scheduleSchema = z.object({ endsAt: z.number().int(), subscription: subscriptionSchema });
const cancelSchema = z.object({ id: z.string().regex(/^[\w-]{8,200}$/) });

const qstash = (path: string, init: RequestInit) =>
  fetch(`${QSTASH}/v2/${path}`, { ...init, headers: { Authorization: `Bearer ${process.env.QSTASH_TOKEN}`, ...init.headers }, signal: AbortSignal.timeout(8_000) });

function refuse(req: NextRequest): NextResponse | null {
  if (!isSameOrigin(req)) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  if (!rateLimit(`remind:${hashIp(clientIp(req))}`, 300, 60 * 60 * 1000)) return rateLimitResponse();
  return process.env.QSTASH_TOKEN ? null : NextResponse.json({ error: "Unavailable" }, { status: 503 });
}

/** Sends this browser a notification when its session ends. Nothing about the player is stored. */
export async function POST(req: NextRequest) {
  const refused = refuse(req);
  if (refused) return refused;
  const body = scheduleSchema.safeParse(await readBody(req, 4_000));
  const delay = body.success ? Math.ceil((body.data.endsAt - Date.now()) / 1000) : 0;
  if (!body.success || delay < 1 || delay > MAX_SESSION_SECONDS) return NextResponse.json({ error: "Invalid" }, { status: 400 });

  const response = await qstash(`publish/${APP_URL}/api/notifications/focus-fire`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Upstash-Delay": `${delay}s`, "Upstash-Retries": "1" },
    body: JSON.stringify({ subscription: body.data.subscription }),
  }).catch(() => null);
  if (!response?.ok) {
    console.error("[remind]", response?.status);
    return NextResponse.json({ error: "Unavailable" }, { status: 502 });
  }
  const { messageId } = (await response.json()) as { messageId: string };
  return NextResponse.json({ id: messageId });
}

/** The session was paused or ended early. */
export async function DELETE(req: NextRequest) {
  const refused = refuse(req);
  if (refused) return refused;
  const body = cancelSchema.safeParse(await readBody(req, 500));
  if (!body.success) return NextResponse.json({ error: "Invalid" }, { status: 400 });
  await qstash(`messages/${body.data.id}`, { method: "DELETE" }).catch(() => null); // already sent is fine too
  return NextResponse.json({ ok: true });
}
