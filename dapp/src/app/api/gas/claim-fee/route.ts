import { claimFee } from "@/server/gas";
import { gasRoute } from "@/server/gas/route";

// POST { player }: asks GoodDollar to send this player the CELO for today's claim.
// Replies { hash }, null when they have enough already, or { code, reason }.
export const runtime = "nodejs";
export const maxDuration = 30;
export const POST = gasRoute("claim-fee", claimFee);
