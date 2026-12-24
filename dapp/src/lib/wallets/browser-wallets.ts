// Wallets that put themselves on the page: extensions such as MetaMask, and the
// browsers inside wallet apps. They announce themselves (EIP-6963), so several can
// be installed at once. Older ones only fill in window.ethereum.
import type { EIP1193Provider } from "viem";
import { readJson, writeJson } from "@/lib/storage";

export interface BrowserWallet {
  /** The wallet's own id, such as io.metamask. */
  id: string;
  name: string;
  /** A picture the wallet brings along, or null. */
  icon: string | null;
  provider: EIP1193Provider;
}

const CHOSEN = "focuspet.browser-wallet";
const OLD_STYLE = "window.ethereum";
/** They answer straight away, except while the page is still loading. */
const ANSWER_MS = 400;

let wallets: readonly BrowserWallet[] = [];
const listeners = new Set<() => void>();
let listening = false;

function hear(event: Event): void {
  const { info, provider } = (event as CustomEvent<{ info?: Record<string, unknown>; provider?: EIP1193Provider }>).detail ?? {};
  if (!provider || typeof info?.rdns !== "string" || typeof info.name !== "string") return;
  if (wallets.some((w) => w.id === info.rdns)) return;
  // Only pictures that come with it: an address would tell another site who is here.
  const icon = typeof info.icon === "string" && info.icon.startsWith("data:image/") ? info.icon : null;
  wallets = [...wallets, { id: info.rdns, name: info.name.slice(0, 40), icon, provider }];
  listeners.forEach((listener) => listener());
}

function listen(): void {
  if (listening || typeof window === "undefined") return;
  listening = true;
  window.addEventListener("eip6963:announceProvider", hear);
  window.dispatchEvent(new Event("eip6963:requestProvider"));
}

let oldStyle: BrowserWallet | null = null;
function oldStyleWallet(): BrowserWallet | null {
  const provider = (window as { ethereum?: EIP1193Provider & { isMetaMask?: boolean } }).ethereum;
  if (!provider) return null;
  if (oldStyle?.provider !== provider) oldStyle = { id: OLD_STYLE, name: "Browser wallet", icon: null, provider };
  return oldStyle;
}

const NONE: readonly BrowserWallet[] = [];
let shown: readonly BrowserWallet[] = NONE;

/** For useSyncExternalStore. */
export const browserWallets = {
  subscribe(listener: () => void): () => void {
    listen();
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  read(): readonly BrowserWallet[] {
    listen();
    if (wallets.length > 0) return wallets;
    const old = oldStyleWallet();
    if (!old) return NONE;
    if (shown[0] !== old) shown = [old];
    return shown;
  },
  onServer: () => NONE,
};

export const chooseBrowserWallet = (wallet: BrowserWallet): void => writeJson(CHOSEN, wallet.id);

/** The wallet the player picked, now or on an earlier visit, if it's still there. */
export function chosenBrowserWallet(): BrowserWallet | undefined {
  if (typeof window === "undefined") return undefined;
  const id = readJson(CHOSEN);
  return browserWallets.read().find((w) => w.id === id);
}

/** Gives the chosen wallet a moment to show up after a page load. */
export async function waitForBrowserWallet(): Promise<void> {
  const until = Date.now() + ANSWER_MS;
  while (!chosenBrowserWallet() && Date.now() < until) await new Promise((r) => setTimeout(r, 50));
}
