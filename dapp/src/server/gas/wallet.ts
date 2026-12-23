import "server-only";
import {
  createPublicClient, createWalletClient, http, keccak256,
  type Address, type Hash, type Hex, type HttpTransport, type PublicClient, type WalletClient,
} from "viem";
import { privateKeyToAccount, type PrivateKeyAccount } from "viem/accounts";
import { celo } from "viem/chains";
import { LOW_BALANCE, MAX_FEE_PER_GAS, type GasConfig } from "./config";
import { GasError } from "./errors";
import type { GasStore } from "./store";

const NONCE_ERROR = /nonce too low|nonce has already been used|replacement transaction underpriced|invalid nonce/i;
const ALREADY_SENT = /already known|already imported|known transaction/i;
const REFUSED = /insufficient funds|intrinsic gas|exceeds block gas limit|fee cap|underpriced/i;
const MAX_TRIES = 3;

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** The wallet that pays for players, and the only thing that uses its key. */
export class GasWallet {
  readonly publicClient: PublicClient<HttpTransport, typeof celo>;
  private readonly account: PrivateKeyAccount;
  private readonly walletClient: WalletClient<HttpTransport, typeof celo, PrivateKeyAccount>;

  constructor(config: GasConfig, private readonly store: GasStore) {
    const transport = http(config.rpcUrl, { timeout: 10_000, retryCount: 1 });
    this.account = privateKeyToAccount(config.privateKey);
    this.publicClient = createPublicClient({ chain: celo, transport });
    this.walletClient = createWalletClient({ account: this.account, chain: celo, transport });
  }

  get address(): Address {
    return this.account.address;
  }

  async fees(): Promise<{ maxFeePerGas: bigint; maxPriorityFeePerGas: bigint }> {
    const { maxFeePerGas, maxPriorityFeePerGas } = await this.publicClient.estimateFeesPerGas({ type: "eip1559" });
    if (maxFeePerGas > MAX_FEE_PER_GAS) throw new GasError("UNAVAILABLE", "network fees are too high");
    return { maxFeePerGas, maxPriorityFeePerGas };
  }

  /**
   * Sends one transaction and returns its hash. The transaction is signed first,
   * so its hash is known even if the network drops while sending it.
   */
  async send(tx: { to: Address; data: Hex; gas: bigint; maxFeePerGas: bigint; maxPriorityFeePerGas: bigint }): Promise<Hash> {
    for (let attempt = 1; ; attempt++) {
      const networkNonce = await this.publicClient.getTransactionCount({ address: this.address, blockTag: "pending" });
      const nonce = await this.store.takeNonce(this.address, networkNonce);
      const signed = await this.walletClient.signTransaction({ ...tx, nonce, type: "eip1559" });
      const hash = keccak256(signed);
      try {
        await this.publicClient.sendRawTransaction({ serializedTransaction: signed });
        return hash;
      } catch (error) {
        const message = messageOf(error);
        if (ALREADY_SENT.test(message)) return hash;
        if (NONCE_ERROR.test(message) && attempt < MAX_TRIES) continue;
        if (NONCE_ERROR.test(message) || REFUSED.test(message)) {
          await this.store.returnNonce(this.address, nonce).catch(() => {});
          throw error;
        }
        // The connection failed, so it may or may not have arrived. Sending the
        // same signed bytes again is harmless.
        await this.publicClient.sendRawTransaction({ serializedTransaction: signed }).catch(() => {});
        return hash;
      }
    }
  }

  async warnIfLow(): Promise<void> {
    const balance = await this.publicClient.getBalance({ address: this.address });
    if (balance < LOW_BALANCE) console.warn(`[gas] LOW BALANCE: ${this.address} has ${Number(balance) / 1e18} CELO left`);
  }
}
