import "server-only";
import webpush from "web-push";
import { z } from "zod";
import { supabaseAdmin } from "./supabase";

/** The servers browsers really use. Anything else could point us at a private address. */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /\.push\.apple\.com$/, /\.notify\.windows\.com$/];

export const subscriptionSchema = z.object({
  endpoint: z.url({ protocol: /^https$/ }).max(1_000).refine((url) => PUSH_HOSTS.some((host) => host.test(new URL(url).hostname))),
  keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }),
});
export type Subscription = z.infer<typeof subscriptionSchema>;

export interface PushMessage {
  title: string;
  body: string;
  url: string;
  /** A new message with the same tag replaces the old one. */
  tag: string;
}

let ready = false;
function setUp(): void {
  if (ready) return;
  const { VAPID_SUBJECT, NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY } = process.env;
  if (!VAPID_SUBJECT || !NEXT_PUBLIC_VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) throw new Error("Push notifications are not configured");
  webpush.setVapidDetails(VAPID_SUBJECT, NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
  ready = true;
}

/** "gone" when the player switched notifications off in their browser. */
export async function sendPush(subscription: Subscription, message: PushMessage): Promise<"sent" | "gone" | "failed"> {
  setUp();
  try {
    await webpush.sendNotification(subscription, JSON.stringify(message), { TTL: 6 * 60 * 60 });
    return "sent";
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) return "gone";
    console.error("[push]", status ?? error);
    return "failed";
  }
}

const PAGE = 500;
const AT_ONCE = 50;

/** Sends each subscriber the message `write` makes for them, or none. Forgets the ones who left. */
export async function notifySubscribers(write: (addresses: string[]) => Promise<(address: string) => PushMessage | null>): Promise<{ sent: number; removed: number }> {
  const db = supabaseAdmin();
  const gone: string[] = [];
  let sent = 0;
  let after = "";
  for (;;) {
    const { data, error } = await db.from("push_subscriptions").select("address, subscription").gt("address", after).order("address").limit(PAGE);
    if (error) throw error;
    if (data.length === 0) break;
    after = data[data.length - 1].address;

    const messageFor = await write(data.map((row) => row.address.toLowerCase()));
    const mail = data.flatMap((row) => {
      const message = messageFor(row.address.toLowerCase());
      const subscription = subscriptionSchema.safeParse(row.subscription);
      return message && subscription.success ? [{ address: row.address as string, subscription: subscription.data, message }] : [];
    });
    for (let i = 0; i < mail.length; i += AT_ONCE) {
      const results = await Promise.all(mail.slice(i, i + AT_ONCE).map(async ({ address, subscription, message }) => ({ address, result: await sendPush(subscription, message) })));
      sent += results.filter((r) => r.result === "sent").length;
      gone.push(...results.filter((r) => r.result === "gone").map((r) => r.address));
    }
  }
  for (let i = 0; i < gone.length; i += PAGE) await db.from("push_subscriptions").delete().in("address", gone.slice(i, i + PAGE));
  return { sent, removed: gone.length };
}
