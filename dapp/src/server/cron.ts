import "server-only";
import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

/** Vercel sends CRON_SECRET with every scheduled call. Without one set, nobody gets in. */
function isVercelCron(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export function cronRoute(name: string, job: () => Promise<object>) {
  return async function GET(req: NextRequest): Promise<NextResponse> {
    if (!isVercelCron(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    try {
      return NextResponse.json(await job());
    } catch (error) {
      console.error(`[cron/${name}]`, error);
      return NextResponse.json({ error: "Failed" }, { status: 500 });
    }
  };
}
