// Valora connects over WalletConnect, even inside its own browser: it doesn't
// put a wallet on the page. It's offered only there, and opens Valora's connect
// screen directly instead of WalletConnect's wallet list.
import { createConnector } from "wagmi";
import { getAddress, UserRejectedRequestError, type EIP1193Provider } from "viem";
import { celo } from "viem/chains";
import type { EthereumProvider } from "@walletconnect/ethereum-provider";
import { APP_URL, WALLETCONNECT_PROJECT_ID } from "@/config/env";
import { CELO_RPCS } from "@/config/rpc";
import { PlayerError } from "@/lib/errors";
import { signedInWith } from "./session-hint";

type Provider = InstanceType<typeof EthereumProvider>;

/** The link that opens Valora on its connect screen. */
export const valoraPairingLink = (uri: string) => `celo://wallet/wc?uri=${encodeURIComponent(uri)}`;

const SOCIAL_APPS = /Instagram|FBAN|FBAV|FB_IAB|FBIOS|Messenger|TikTok|musical_ly|BytedanceWebview|Twitter|Telegram|Snapchat|LinkedInApp|\bLine\//i;

/**
 * Whether this looks like Valora's own browser. Valora doesn't say so, but its
 * user agent is a plain in-app one with nothing added, unlike Safari, Chrome,
 * social apps and other wallets.
 */
export function isValoraBrowser(): boolean {
  if (typeof window === "undefined" || (window as { ethereum?: unknown }).ethereum) return false;
  if ((navigator as { standalone?: boolean }).standalone) return false;
  const ua = navigator.userAgent;
  if (SOCIAL_APPS.test(ua)) return false;
  const ios = /\((iPhone|iPod|iPad)/.test(ua) && /\(KHTML, like Gecko\) Mobile\/\w+\s*$/.test(ua);
  const android = /;\s*wv\)/.test(ua) && /Version\/[\d.]+ Chrome\/[\d.]+ (Mobile )?Safari\/[\d.]+\s*$/.test(ua);
  return ios || android;
}

async function createProvider(projectId: string): Promise<Provider> {
  const { EthereumProvider } = await import("@walletconnect/ethereum-provider");
  return EthereumProvider.init({
    projectId,
    optionalChains: [celo.id],
    optionalMethods: ["eth_sendTransaction", "personal_sign", "eth_signTypedData_v4"],
    rpcMap: { [celo.id]: CELO_RPCS[0] },
    showQrModal: false,
    disableProviderPing: true,
    metadata: {
      name: "FocusPet",
      description: "Focus, and watch your pet grow.",
      url: window.location.origin,
      icons: [`${APP_URL}/icons/192.png`],
    },
  });
}

let loading: Promise<Provider> | null = null;

function getProvider(): Promise<Provider> {
  if (!WALLETCONNECT_PROJECT_ID) return Promise.reject(new PlayerError("unknown", "Valora sign-in isn't available right now."));
  loading ??= createProvider(WALLETCONNECT_PROJECT_ID).catch((error) => {
    loading = null; // so the next tap can try again
    throw error;
  });
  return loading;
}

type UriListener = (uri: string) => void;
const uriListeners = new Set<UriListener>();

/** Hear about the pairing code as soon as there is one. Returns a stop function. */
export function onPairingUri(listener: UriListener): () => void {
  uriListeners.add(listener);
  return () => uriListeners.delete(listener);
}

/** Stop waiting for the wallet. The pending connect fails as cancelled. */
let abortPairing: (() => void) | null = null;
export const cancelPairing = () => abortPairing?.();

export function valoraConnector() {
  const inUse = () => loading !== null || signedInWith() === "valora";

  return createConnector((config) => {
    const onAccountsChanged = (accounts: string[]) => {
      if (accounts.length === 0) onDisconnect();
      else config.emitter.emit("change", { accounts: accounts.map((a) => getAddress(a)) });
    };
    const onDisconnect = () => config.emitter.emit("disconnect");
    const watched = new WeakSet<Provider>();
    const watch = (provider: Provider) => {
      if (watched.has(provider)) return;
      watched.add(provider);
      provider.on("display_uri", (uri: string) => uriListeners.forEach((listen) => listen(uri)));
      provider.on("accountsChanged", onAccountsChanged);
      provider.on("disconnect", onDisconnect);
      provider.on("session_delete", onDisconnect); // disconnected from inside Valora
    };

    return {
      id: "valora",
      name: "Valora",
      type: "valora",
      async connect() {
        const provider = await getProvider();
        watch(provider);
        if (!provider.session) {
          const cancelled = new Promise<never>((_, reject) => {
            abortPairing = () => reject(new UserRejectedRequestError(new Error("Pairing cancelled")));
          });
          try {
            await Promise.race([provider.connect({ optionalChains: [celo.id] }), cancelled]);
          } finally {
            abortPairing = null;
          }
        }
        // Never eth_requestAccounts here: it would start a second pairing.
        const accounts = provider.accounts.map((a) => getAddress(a));
        if (accounts.length === 0) throw new PlayerError("unknown", "Valora didn't share an account. Please try again.");
        return { accounts: accounts as never, chainId: celo.id };
      },
      async disconnect() {
        if (!inUse()) return;
        const provider = await getProvider();
        // Valora may have ended the session already.
        await provider.disconnect().catch(() => {});
      },
      async getAccounts() {
        return (await getProvider()).accounts.map((a) => getAddress(a));
      },
      async getChainId() {
        return celo.id;
      },
      async getProvider() {
        return inUse() ? ((await getProvider()) as unknown as EIP1193Provider) : undefined;
      },
      async isAuthorized() {
        if (!WALLETCONNECT_PROJECT_ID || !inUse()) return false;
        const provider = await getProvider().catch(() => null);
        return !!provider?.session && provider.accounts.length > 0;
      },
      onAccountsChanged,
      onChainChanged() {},
      onDisconnect,
    };
  });
}
