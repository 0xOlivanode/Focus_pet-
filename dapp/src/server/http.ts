import "server-only";
import { createHmac } from "node:crypto";
import type { NextRequest } from "next/server";

/** The caller's address as Vercel reports it. */
export function clientIp(req: NextRequest): string {
  return req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}

/** Lets us count requests per network without storing anyone's address. */
export function hashIp(ip: string): string {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "local";
  return createHmac("sha256", secret).update(ip).digest("hex").slice(0, 32);
}

/** False for requests another website makes through someone's browser. */
export function isSameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host === req.headers.get("host");
  } catch {
    return false;
  }
}

/** Reads a JSON body, refusing big ones before parsing them. */
export async function readBody(req: NextRequest, maxBytes = 16_000): Promise<unknown> {
  const text = await req.text();
  if (text.length > maxBytes) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Lets Vercel answer everyone from its cache: fresh for `seconds`, then refreshed in the background. */
export const cachedFor = (seconds: number, stale: number) => ({ "Cache-Control": `public, s-maxage=${seconds}, stale-while-revalidate=${stale}` });
export const NOT_CACHED = { "Cache-Control": "no-store" };
