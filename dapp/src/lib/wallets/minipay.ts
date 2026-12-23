// MiniPay puts its wallet on window.ethereum, sometimes a moment after the page
// has loaded.
import type { EIP1193Provider } from "viem";

export type MiniPayProvider = EIP1193Provider & { isMiniPay: true };

const LOOK_EVERY_MS = 50;
const GIVE_UP_AFTER_MS = 800;

export const ADD_CASH_URL = "https://link.minipay.xyz/add_cash";

export function miniPayProvider(): MiniPayProvider | undefined {
  if (typeof window === "undefined") return undefined;
  const provider = (window as { ethereum?: Partial<MiniPayProvider> }).ethereum;
  return provider?.isMiniPay ? (provider as MiniPayProvider) : undefined;
}

/** Resolves true as soon as MiniPay shows up, or false if it doesn't. */
export function detectMiniPay(): Promise<boolean> {
  return new Promise((resolve) => {
    if (miniPayProvider()) return resolve(true);
    const startedAt = Date.now();
    const timer = setInterval(() => {
      const found = !!miniPayProvider();
      if (!found && Date.now() - startedAt < GIVE_UP_AFTER_MS) return;
      clearInterval(timer);
      resolve(found);
    }, LOOK_EVERY_MS);
  });
}
