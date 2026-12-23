import { NextResponse, type NextRequest } from "next/server";
import { isAddress } from "viem";
import { cachedFor, NOT_CACHED } from "@/server/http";
import { playerHistory } from "@/server/subgraph";

/** GET /api/players/0x… What a player did day by day, and how their past seasons ended. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  if (!isAddress(address, { strict: false })) return NextResponse.json({ error: "Not an address" }, { status: 400 });
  try {
    return NextResponse.json(await playerHistory(address), { headers: cachedFor(30, 300) });
  } catch (error) {
    console.error("[players]", error);
    return NextResponse.json({ error: "Unavailable" }, { status: 502, headers: NOT_CACHED });
  }
}
