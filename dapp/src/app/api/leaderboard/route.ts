import { NextResponse, type NextRequest } from "next/server";
import { isPeriod } from "@/lib/game/leaderboard";
import { cachedFor, NOT_CACHED } from "@/server/http";
import { leaderboard } from "@/server/subgraph";

/** GET /api/leaderboard?period=week|season. One answer a minute, whoever asks. */
export async function GET(req: NextRequest) {
  const period = req.nextUrl.searchParams.get("period");
  if (!isPeriod(period)) return NextResponse.json({ error: "Unknown period" }, { status: 400 });
  try {
    return NextResponse.json(await leaderboard(period), { headers: cachedFor(60, 600) });
  } catch (error) {
    console.error("[leaderboard]", error);
    return NextResponse.json({ error: "Unavailable" }, { status: 502, headers: NOT_CACHED });
  }
}
