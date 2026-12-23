// Browser notifications: when a session ends, before a streak does, and a recap
// each week. MiniPay and most in-app browsers can't show them, so nothing depends on it.
import type { Address } from "viem";
import { PlayerError } from "./errors";
import { readJson, removeKey, writeJson } from "./storage";

const VAPID_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
const REMINDER_KEY = "focuspet.reminder";

export type PushState = "unsupported" | "off" | "on" | "blocked";

const isSupported = () => !!VAPID_KEY && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

async function subscription(): Promise<PushSubscription | null> {
  if (!isSupported() || Notification.permission !== "granted") return null;
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager.getSubscription()) ?? null;
}

export async function pushState(): Promise<PushState> {
  if (!isSupported()) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  return (await subscription()) ? "on" : "off";
}

const send = (path: string, method: "POST" | "DELETE", body: object) =>
  fetch(`/api/notifications/${path}`, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive: true });

/** The key as bytes: Safari doesn't accept the text form. */
function keyBytes(key: string): Uint8Array<ArrayBuffer> {
  const base64 = key.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(key.length / 4) * 4, "=");
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

export async function turnOnPush(player: Address): Promise<PushState> {
  if (!isSupported()) return "unsupported";
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "blocked" : "off";
  await navigator.serviceWorker.register("/sw.js");
  const registration = await navigator.serviceWorker.ready;
  const subscribed = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_KEY!) });
  const response = await send("subscribe", "POST", { address: player, subscription: subscribed.toJSON() });
  if (!response.ok) {
    await subscribed.unsubscribe();
    throw new PlayerError("network", "Couldn't switch notifications on. Try again in a moment.");
  }
  return "on";
}

export async function turnOffPush(player: Address): Promise<PushState> {
  const subscribed = await subscription();
  if (subscribed) {
    await send("subscribe", "DELETE", { address: player, subscription: subscribed.toJSON() }).catch(() => {});
    await subscribed.unsubscribe();
  }
  return "off";
}

// ── "Your session is done" ────────────────────────────────────────────────────
// One after the other, so a quick pause can't overtake the start before it.
let queue: Promise<void> = Promise.resolve();
const inTurn = (work: () => Promise<void>) => { queue = queue.then(work).catch(() => {}); };

async function cancel(): Promise<void> {
  const id = readJson(REMINDER_KEY);
  if (typeof id !== "string") return;
  removeKey(REMINDER_KEY);
  await send("schedule-focus", "DELETE", { id });
}

export function scheduleReminder(endsAt: number): void {
  inTurn(async () => {
    await cancel();
    const subscribed = await subscription();
    if (!subscribed) return;
    const response = await send("schedule-focus", "POST", { endsAt, subscription: subscribed.toJSON() });
    if (response.ok) writeJson(REMINDER_KEY, ((await response.json()) as { id: string }).id);
  });
}

export const cancelReminder = () => inTurn(cancel);
