import { createConfig, fallback, http, injected } from "wagmi";
import { celo } from "wagmi/chains";
import { CELO_RPCS } from "@/config/rpc";
import { chosenBrowserWallet } from "./browser-wallets";
import { magicConnector } from "./magic";
import { miniPayProvider } from "./minipay";
import { PARTNER_KINDS, PARTNERS } from "./partners";
import { walletConnectConnector } from "./walletconnect";

const miniPayConnector = injected({
  shimDisconnect: false,
  target: () => ({ id: "minipay", name: "MiniPay", provider: () => miniPayProvider() }),
});

const browserConnector = injected({
  shimDisconnect: false,
  target: () => ({ id: "browser", name: "Browser wallet", provider: () => chosenBrowserWallet()?.provider }),
});

export const wagmiConfig = createConfig({
  chains: [celo],
  connectors: [
    miniPayConnector,
    magicConnector("magic", "Email or Google"),
    ...PARTNER_KINDS.map((kind) => magicConnector(kind, PARTNERS[kind].name)),
    walletConnectConnector("valora", "Valora"),
    browserConnector,
    walletConnectConnector("phone", "Your wallet"),
  ],
  // The app lists wallet extensions itself, and only when someone asks for them.
  multiInjectedProviderDiscovery: false,
  // SessionProvider decides which wallet to bring back, so wagmi keeps nothing.
  storage: null,
  transports: {
    [celo.id]: fallback(CELO_RPCS.map((url) => http(url, { batch: true }))),
  },
});
