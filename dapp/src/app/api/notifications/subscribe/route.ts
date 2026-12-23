import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isAddress } from "viem";
import { clientIp, hashIp, isSameOrigin, readBody } from "@/server/http";
import { subscriptionSchema } from "@/server/push";
import { rateLimit, rateLimitResponse } from "@/server/rate-limit";
import { supabaseAdmin } from "@/server/supabase";

const bodySchema = z.object({ address: z.string().refine((a) => isAddress(a)).transform((a) => a.toLowerCase()), subscription: subscriptionSchema });

async function read(req: NextRequest) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  if (!rateLimit(`push:${hashIp(clientIp(req))}`, 60, 60 * 60 * 1000)) return rateLimitResponse();
  const body = bodySchema.safeParse(await readBody(req, 4_000));
  return body.success ? body.data : NextResponse.json({ error: "Invalid" }, { status: 400 });
}

/** Streak reminders and the weekly recap go to this browser from now on. */
export async function POST(req: NextRequest) {
  const body = await read(req);
  if (body instanceof NextResponse) return body;
  const { error } = await supabaseAdmin().from("push_subscriptions").upsert(body, { onConflict: "address" });
  if (error) {
    console.error("[subscribe]", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}

/** Only the browser that subscribed knows its endpoint, so nobody else can switch it off. */
export async function DELETE(req: NextRequest) {
  const body = await read(req);
  if (body instanceof NextResponse) return body;
  const { error } = await supabaseAdmin().from("push_subscriptions").delete().eq("address", body.address).eq("subscription->>endpoint", body.subscription.endpoint);
  if (error) {
    console.error("[unsubscribe]", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
