import { createConfig, fallback, http, injected } from "wagmi";
import { celo } from "wagmi/chains";
import { CELO_RPCS } from "@/config/rpc";
import { magicConnector } from "./magic";
import { miniPayProvider } from "./minipay";
import { valoraConnector } from "./valora";

const miniPayConnector = injected({
  shimDisconnect: false,
  target: () => ({ id: "minipay", name: "MiniPay", provider: () => miniPayProvider() }),
});

export const wagmiConfig = createConfig({
  chains: [celo],
  connectors: [miniPayConnector, magicConnector(), valoraConnector()],
  // Only the three sign-ins above, not every wallet extension in the browser.
  multiInjectedProviderDiscovery: false,
  // SessionProvider decides which wallet to bring back, so wagmi keeps nothing.
  storage: null,
  transports: {
    [celo.id]: fallback(CELO_RPCS.map((url) => http(url, { batch: true }))),
  },
});
