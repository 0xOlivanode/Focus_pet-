// One way to use all three wallets: sign a message or send a transaction.
import { concat, createWalletClient, custom, numberToHex, type Address, type EIP1193Provider, type Hash, type Hex, type TypedDataDefinition } from "viem";
import { celo } from "viem/chains";
import { ATTRIBUTION_SUFFIX, USDT_FEE_CURRENCY } from "@/config/contracts";
import type { WalletKind } from "./types";

export interface PlayerWallet {
  kind: WalletKind;
  player: Address;
  signTypedData(message: unknown): Promise<Hex>;
  sendTransaction(tx: { to: Address; data: Hex; gas: bigint }): Promise<Hash>;
}

export function playerWallet(kind: WalletKind, player: Address, provider: EIP1193Provider): PlayerWallet {
  const client = createWalletClient({ account: player, chain: celo, transport: custom(provider) });
  return {
    kind,
    player,
    signTypedData: (message) => client.signTypedData(message as TypedDataDefinition),
    // Sent to the wallet as is. viem would first fill in fees meant for CELO, and
    // MiniPay picks its own: its players pay fees in dollars.
    sendTransaction: ({ to, data, gas }) =>
      provider.request({
        method: "eth_sendTransaction",
        params: [{
          from: player,
          to,
          data: concat([data, ATTRIBUTION_SUFFIX]),
          gas: numberToHex(gas),
          ...(kind === "minipay" && { feeCurrency: USDT_FEE_CURRENCY }),
        } as never],
      }),
  };
}
