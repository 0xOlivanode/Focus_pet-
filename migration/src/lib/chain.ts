import { createPublicClient, createWalletClient, custom, http, type EIP1193Provider } from "viem";
import { CHAIN } from "@/config/contracts";

/** Celo's own free public node. */
const RPC_URL = "https://forno.celo.org";

export const publicClient = createPublicClient({
  chain: CHAIN,
  transport: http(RPC_URL),
});

export function walletClientFromProvider(provider: EIP1193Provider, account: `0x${string}`) {
  return createWalletClient({
    account,
    chain: CHAIN,
    transport: custom(provider),
  });
}
