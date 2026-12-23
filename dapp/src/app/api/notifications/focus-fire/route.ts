import { NextResponse, type NextRequest } from "next/server";
import { Receiver } from "@upstash/qstash";
import { z } from "zod";
import { sendPush, subscriptionSchema } from "@/server/push";

const bodySchema = z.object({ subscription: subscriptionSchema });

/** Called by QStash when a session ends (see schedule-focus). */
export async function POST(req: NextRequest) {
  const { QSTASH_CURRENT_SIGNING_KEY: currentSigningKey, QSTASH_NEXT_SIGNING_KEY: nextSigningKey } = process.env;
  if (!currentSigningKey || !nextSigningKey) return NextResponse.json({ error: "Unavailable" }, { status: 503 });
  const text = await req.text();
  const signature = req.headers.get("upstash-signature") ?? "";
  const genuine = await new Receiver({ currentSigningKey, nextSigningKey }).verify({ signature, body: text }).catch(() => false);
  if (!genuine) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = bodySchema.safeParse(JSON.parse(text));
  if (!body.success) return NextResponse.json({ error: "Invalid" }, { status: 400 });
  const result = await sendPush(body.data.subscription, { title: "Session complete", body: "Nice work. Open FocusPet to collect your XP.", url: "/app", tag: "session" });
  return NextResponse.json({ result });
}
