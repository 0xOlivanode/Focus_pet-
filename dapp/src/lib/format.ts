import type { Currency } from "@/lib/game/actions";

const DECIMALS: Record<Currency, number> = { "G$": 18, USDT: 6 };

/** Rounded down to cents, so a balance never looks bigger than it is. */
export function toNumber(amount: bigint, currency: Currency): number {
  return Number(amount / 10n ** BigInt(DECIMALS[currency] - 2)) / 100;
}

/** "$0.25" for USDT, "1,250 G$" for GoodDollars. */
export function formatMoney(amount: bigint, currency: Currency): string {
  const value = toNumber(amount, currency);
  if (currency === "USDT") return `$${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return `${value.toLocaleString("en-US", { maximumFractionDigits: 2 })} G$`;
}

/** What someone still needs, rounded up to a cent so it's never too little. */
export function formatShortfall(amount: bigint, currency: Currency): string {
  const cent = 10n ** BigInt(DECIMALS[currency] - 2);
  return formatMoney(((amount + cent - 1n) / cent) * cent, currency);
}

/** For small places: "$12.50", "1,380 G$", "12.4K G$". */
export function formatMoneyShort(amount: bigint, currency: Currency): string {
  const value = toNumber(amount, currency);
  if (value < 10_000) return currency === "USDT" ? formatMoney(amount, currency) : `${Math.floor(value).toLocaleString("en-US")} G$`;
  const short = value.toLocaleString("en-US", { notation: "compact", maximumFractionDigits: 1, roundingMode: "floor" });
  return currency === "USDT" ? `$${short}` : `${short} G$`;
}

/** 0.25 as "25.00%", for CSS. */
export const percentOf = (fraction: number) => `${(fraction * 100).toFixed(2)}%`;

export const shortAddress = (address: string) => `${address.slice(0, 6)}…${address.slice(-4)}`;

export const plural = (count: number, word: string) => `${count.toLocaleString("en-US")} ${word}${count === 1 ? "" : "s"}`;

/** "45 sec", "25 min", "1h 30m", "12h". */
export function formatDuration(seconds: number): string {
  if (seconds < 60) return `${Math.round(seconds)} sec`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60).toLocaleString("en-US")}h${rest ? ` ${rest}m` : ""}`;
}

/** "24:59", or "1:24:59" from an hour up. */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const pad = (n: number) => String(n).padStart(2, "0");
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  return hours ? `${hours}:${pad(minutes)}:${pad(s % 60)}` : `${pad(minutes)}:${pad(s % 60)}`;
}
