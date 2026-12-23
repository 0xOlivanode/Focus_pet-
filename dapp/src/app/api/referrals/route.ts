import { NextResponse, type NextRequest } from "next/server";
import { isAddress, zeroAddress } from "viem";
import { clientIp, hashIp, isSameOrigin, NOT_CACHED, readBody } from "@/server/http";
import { rateLimit, rateLimitResponse } from "@/server/rate-limit";
import { supabaseAdmin } from "@/server/supabase";

const HOUR_MS = 60 * 60 * 1000;
const PER_IP_PER_HOUR = 200;

/** GET /api/referrals?address=0x… Who invited this player, or the zero address. */
export async function GET(req: NextRequest) {
  const address = req.nextUrl.searchParams.get("address");
  if (!address || !isAddress(address)) return NextResponse.json({ inviter: zeroAddress });
  const { data, error } = await supabaseAdmin().from("referrals").select("inviter_address").eq("invitee_address", address.toLowerCase()).maybeSingle();
  if (error) console.error("[referrals]", error);
  return NextResponse.json({ inviter: data?.inviter_address ?? zeroAddress }, { headers: NOT_CACHED });
}

/** POST { invitee, inviter }. The first inviter counts. */
export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  if (!rateLimit(`referral:${hashIp(clientIp(req))}`, PER_IP_PER_HOUR, HOUR_MS)) return rateLimitResponse();
  const { invitee, inviter } = ((await readBody(req, 500)) ?? {}) as { invitee?: unknown; inviter?: unknown };
  if (typeof invitee !== "string" || typeof inviter !== "string" || !isAddress(invitee) || !isAddress(inviter)) {
    return NextResponse.json({ error: "Invalid addresses" }, { status: 400 });
  }
  const row = { invitee_address: invitee.toLowerCase(), inviter_address: inviter.toLowerCase() };
  if (row.invitee_address === row.inviter_address) return NextResponse.json({ ok: true });

  const { error } = await supabaseAdmin().from("referrals").insert(row);
  if (error && error.code !== "23505") { // 23505: they already have an inviter
    console.error("[referrals]", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
