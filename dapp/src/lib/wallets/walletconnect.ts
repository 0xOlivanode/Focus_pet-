// Wallet apps connect over WalletConnect: Valora inside its own browser, which
// doesn't put a wallet on the page, and any other wallet on someone's phone.
// The app shows its own screens instead of WalletConnect's wallet list.
import { createConnector } from "wagmi";
import { getAddress, UserRejectedRequestError, type EIP1193Provider } from "viem";
import { celo } from "viem/chains";
import type { EthereumProvider } from "@walletconnect/ethereum-provider";
import { APP_URL, WALLETCONNECT_PROJECT_ID } from "@/config/env";
import { CELO_RPCS } from "@/config/rpc";
import { PlayerError } from "@/lib/errors";
import { signedInWith } from "./session-hint";

type Provider = InstanceType<typeof EthereumProvider>;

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
  if (!WALLETCONNECT_PROJECT_ID) return Promise.reject(new PlayerError("unknown", "Connecting a wallet app isn't available right now."));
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

/** A wallet can accept without offering a Celo account. It couldn't do anything here. */
function lacksCelo(provider: Provider): boolean {
  const accounts = Object.values(provider.session?.namespaces ?? {}).flatMap((n) => n.accounts);
  return accounts.length > 0 && !accounts.some((account) => account.startsWith(`eip155:${celo.id}:`));
}

export function walletConnectConnector(id: "valora" | "phone", name: string) {
  const inUse = () => loading !== null || signedInWith() === id;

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
      provider.on("accountsChanged", onAccountsChanged);
      provider.on("disconnect", onDisconnect);
      provider.on("session_delete", onDisconnect); // disconnected from inside the wallet
    };

    return {
      id,
      name,
      type: id,
      async connect() {
        const provider = await getProvider();
        watch(provider);
        if (!provider.session) {
          const cancelled = new Promise<never>((_, reject) => {
            abortPairing = () => reject(new UserRejectedRequestError(new Error("Pairing cancelled")));
          });
          const tell = (uri: string) => uriListeners.forEach((listen) => listen(uri));
          provider.on("display_uri", tell);
          try {
            await Promise.race([provider.connect({ optionalChains: [celo.id] }), cancelled]);
          } finally {
            abortPairing = null;
            provider.removeListener("display_uri", tell);
          }
        }
        if (lacksCelo(provider)) {
          await provider.disconnect().catch(() => {});
          throw new PlayerError("unknown", "That wallet didn't share a Celo account. Turn on the Celo network in it, or use another wallet.");
        }
        // Never eth_requestAccounts here: it would start a second pairing.
        const accounts = provider.accounts.map((a) => getAddress(a));
        if (accounts.length === 0) throw new PlayerError("unknown", `${name} didn't share an account. Please try again.`);
        return { accounts: accounts as never, chainId: celo.id };
      },
      async disconnect() {
        if (!inUse()) return;
        const provider = await getProvider();
        // The wallet may have ended the session already.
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
