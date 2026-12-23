import { NextResponse, type NextRequest } from "next/server";
import { isAddress } from "viem";
import { isWalletKind } from "@/lib/wallets/types";
import { clientIp, hashIp, isSameOrigin, readBody } from "@/server/http";
import { rateLimit, rateLimitResponse } from "@/server/rate-limit";
import { supabaseAdmin } from "@/server/supabase";

const HOUR_MS = 60 * 60 * 1000;
const PER_IP_PER_HOUR = 200;

/** POST { walletAddress, authType }. Notes which wallet a new player came with. */
export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  if (!rateLimit(`register:${hashIp(clientIp(req))}`, PER_IP_PER_HOUR, HOUR_MS)) return rateLimitResponse();
  const { walletAddress, authType } = ((await readBody(req, 500)) ?? {}) as { walletAddress?: unknown; authType?: unknown };
  if (typeof walletAddress !== "string" || !isAddress(walletAddress) || typeof authType !== "string" || !isWalletKind(authType)) {
    return NextResponse.json({ error: "Invalid" }, { status: 400 });
  }
  const { error } = await supabaseAdmin()
    .from("users")
    .upsert({ wallet_address: walletAddress.toLowerCase(), auth_type: authType }, { onConflict: "wallet_address", ignoreDuplicates: true });
  if (error) {
    console.error("[register-user]", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
