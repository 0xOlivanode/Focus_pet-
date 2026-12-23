import { relay } from "@/server/gas";
import { gasRoute } from "@/server/gas/route";

// POST { data }: a FocusForwarder call signed by a player's device key.
// Replies { hash }, or { code, reason }.
export const runtime = "nodejs";
export const maxDuration = 30;
export const POST = gasRoute("relay", relay);
