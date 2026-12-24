// One way to use every wallet: sign a message or send a transaction.
import { concat, createWalletClient, custom, numberToHex, type Address, type EIP1193Provider, type Hash, type Hex, type TypedDataDefinition } from "viem";
import { celo } from "viem/chains";
import { ATTRIBUTION_SUFFIX, USDT_FEE_CURRENCY } from "@/config/contracts";
import { CELO_RPCS } from "@/config/rpc";
import { PlayerError } from "@/lib/errors";
import type { WalletKind } from "./types";

export interface PlayerWallet {
  kind: WalletKind;
  player: Address;
  signMessage(message: string): Promise<Hex>;
  signTypedData(message: unknown): Promise<Hex>;
  sendTransaction(tx: { to: Address; data: Hex; gas: bigint }): Promise<Hash>;
}

/** These wallets are used on other networks too, so they may be on the wrong one. */
const CAN_CHANGE_NETWORK: readonly WalletKind[] = ["browser", "phone"];
const NOT_ADDED = 4902;

async function switchToCelo(provider: EIP1193Provider): Promise<void> {
  const onCelo = async () => Number(await provider.request({ method: "eth_chainId" })) === celo.id;
  if (await onCelo()) return;
  const chainId = numberToHex(celo.id);
  try {
    await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId }] });
  } catch (error) {
    const { code, data } = error as { code?: number; data?: { originalError?: { code?: number } } };
    if (code !== NOT_ADDED && data?.originalError?.code !== NOT_ADDED) throw error;
    await provider.request({
      method: "wallet_addEthereumChain",
      params: [{ chainId, chainName: celo.name, nativeCurrency: celo.nativeCurrency, rpcUrls: [CELO_RPCS[0]], blockExplorerUrls: [celo.blockExplorers.default.url] }],
    });
  }
  if (!(await onCelo())) throw new PlayerError("rejected", "Switch your wallet to the Celo network, then try again.");
}

export function playerWallet(kind: WalletKind, player: Address, provider: EIP1193Provider): PlayerWallet {
  const client = createWalletClient({ account: player, chain: celo, transport: custom(provider) });
  return {
    kind,
    player,
    signMessage: (message) => client.signMessage({ message }),
    signTypedData: (message) => client.signTypedData(message as TypedDataDefinition),
    // Sent to the wallet as is. viem would first fill in fees meant for CELO, and
    // MiniPay picks its own: its players pay fees in dollars.
    sendTransaction: async ({ to, data, gas }) => {
      if (CAN_CHANGE_NETWORK.includes(kind)) await switchToCelo(provider);
      return provider.request({
        method: "eth_sendTransaction",
        params: [{
          from: player,
          to,
          data: concat([data, ATTRIBUTION_SUFFIX]),
          gas: numberToHex(gas),
          ...(kind === "minipay" && { feeCurrency: USDT_FEE_CURRENCY }),
          ...(kind === "browser" && { chainId: numberToHex(celo.id) }), // it refuses if it's on another network
        } as never],
      });
    },
  };
}
