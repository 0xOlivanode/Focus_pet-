// Gets a player's action into the contract, whichever wallet they use.
//
//   Their own wallet  Ordinary transactions. The player confirms each one in
//                     their wallet and pays its network fee.
//   Email or Google   Magic wallets start empty, so the server pays. A key kept
//                     on this device signs actions; G$ purchases are signed by
//                     the wallet as well. Nothing pops up.
import {
  encodeFunctionData, erc20Abi, parseSignature,
  type Address, type Hash, type Hex, type PublicClient, type TransactionReceipt,
} from "viem";
import { focusForwarderAbi } from "@/config/abi/focus-forwarder";
import { CONTRACT_ADDRESS, GDOLLAR_ADDRESS, USDT_ADDRESS } from "@/config/contracts";
import { FORWARDER_ADDRESS } from "@/config/env";
import { contractError, notVerified, PlayerError } from "@/lib/errors";
import { createDeviceKey, forgetDeviceKey, loadDeviceKey, saveDeviceKey, type DeviceKey } from "@/lib/gasless/device-key";
import { RelayError, sendToRelay } from "@/lib/gasless/relay-client";
import { goodDollarPermitMessage, keyActionMessage, keyApprovalMessage } from "@/lib/gasless/typed-data";
import { chooseFeeCurrency, explainRefusal, loadFeeOptions } from "@/lib/wallets/fee-currency";
import type { PlayerWallet } from "@/lib/wallets/player-wallet";
import { isMagicKind, oldFunctionsOnly, oneRequestPerTap, paysFeesInDollars, paysOwnFees } from "@/lib/wallets/types";
import {
  encodeFreeAction, encodeGoodDollarPayment, encodeLegacyFreeAction, encodeLegacyUsdtPurchase, encodePurchase, type FreeAction, type Purchase,
} from "./actions";

/** What the player is waiting for, so the screen can say so. */
export type Stage =
  | "preparing"
  | "confirming" // the wallet is asking to confirm the action
  | "saving";    // sent, waiting for the network

export interface SubmitContext {
  wallet: PlayerWallet;
  client: PublicClient;
  onStage: (stage: Stage) => void;
  /** Hears about each transaction as soon as it is sent. */
  onSent?: (hash: Hash) => void;
}

const SIGNATURE_LIFE_SECONDS = 20 * 60;
const RECEIPT_TIMEOUT_MS = 60_000;
/** Paying a fee in a dollar token, as MiniPay and often Valora do, uses this much extra gas. */
const FEE_CURRENCY_GAS = 85_000n;
/** How many seconds to wait for every node to see an approval. */
const ALLOWANCE_CHECKS = 8;
/** Used when gas can't be estimated. Covers a first session, the costliest action. */
const FALLBACK_GAS = 600_000n;
const FALLBACK_APPROVE_GAS = 100_000n;
/** MiniPay has to hear from us soon after the tap, so on a slow connection we stop checking and ask. */
const CHECK_BEFORE_ASKING_MS = 2_000;

const deadline = () => Math.floor(Date.now() / 1000) + SIGNATURE_LIFE_SECONDS;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** `work`, or `otherwise` if it takes too long to still count as part of the player's tap. */
export function whileTapCounts<T>(wallet: Pick<PlayerWallet, "kind">, work: Promise<T>, otherwise: T, ms = CHECK_BEFORE_ASKING_MS): Promise<T> {
  return oneRequestPerTap(wallet.kind) ? Promise.race([work, wait(ms).then(() => otherwise)]) : work;
}

// ── Ordinary transactions ─────────────────────────────────────────────────────

async function confirmed(client: PublicClient, hash: Hash): Promise<TransactionReceipt> {
  let receipt: TransactionReceipt;
  try {
    receipt = await client.waitForTransactionReceipt({ hash, timeout: RECEIPT_TIMEOUT_MS, pollingInterval: 1_000 });
  } catch {
    throw new PlayerError("network", "This is taking longer than usual. It should show up in a minute.", "SLOW");
  }
  if (receipt.status !== "success") throw new PlayerError("rejected", "That didn't go through. Please try again.");
  return receipt;
}

/** Also catches an action the contract would refuse, before the player pays for it. */
async function estimateGas(context: SubmitContext, to: Address, data: Hex, fallback: bigint, retries = 2): Promise<bigint> {
  try {
    return await context.client.estimateGas({ account: context.wallet.player, to, data });
  } catch (error) {
    if (!/revert|allowance/i.test(String(error))) return fallback;
    // This node may be a moment behind the one that saw the approval.
    if (retries === 0 || !/allowance/i.test(String(error))) throw error;
    await wait(500);
    return estimateGas(context, to, data, fallback, retries - 1);
  }
}

/** Sent and paid for by the player's own wallet. */
export async function sendDirectly(context: SubmitContext, to: Address, data: Hex, fallbackGas = FALLBACK_GAS): Promise<TransactionReceipt> {
  const { wallet, client, onStage, onSent } = context;
  onStage("preparing");
  const inDollars = paysFeesInDollars(wallet.kind);
  const [estimate, feeOptions] = await Promise.all([
    whileTapCounts(wallet, estimateGas(context, to, data, fallbackGas), fallbackGas),
    inDollars ? whileTapCounts(wallet, loadFeeOptions(client, wallet.player), null) : null,
  ]);
  const gas = (estimate * 125n) / 100n + FEE_CURRENCY_GAS;
  const feeCurrency = inDollars ? chooseFeeCurrency(feeOptions, gas, estimate !== fallbackGas) : undefined;
  // Email and Google wallets never ask.
  onStage(isMagicKind(wallet.kind) ? "saving" : "confirming");
  const hash = await wallet.sendTransaction({ to, data, gas, feeCurrency }).catch(async (error: unknown) => {
    throw inDollars ? await explainRefusal(client, wallet.player, gas, error) : error;
  });
  onSent?.(hash);
  onStage("saving");
  return confirmed(client, hash);
}

// ── Requests the server pays for ──────────────────────────────────────────────

function nonceOf(client: PublicClient, forwarder: Address, signer: Address): Promise<bigint> {
  return client.readContract({ address: forwarder, abi: focusForwarderAbi, functionName: "nonces", args: [signer] });
}

async function signKeyAction(client: PublicClient, forwarder: Address, player: Address, key: DeviceKey, data: Hex) {
  const message = { player, data, nonce: await nonceOf(client, forwarder, key.account.address), deadline: deadline() };
  const signature = await key.account.signTypedData(keyActionMessage(forwarder, message));
  return { player, key: key.account.address, deadline: message.deadline, data, signature };
}

async function signKeyApproval({ wallet, client }: SubmitContext, forwarder: Address, key: DeviceKey) {
  const message = {
    player: wallet.player,
    key: key.account.address,
    validUntil: key.validUntil,
    nonce: await nonceOf(client, forwarder, wallet.player),
    deadline: deadline(),
  };
  const signature = await wallet.signTypedData(keyApprovalMessage(forwarder, message));
  return { player: message.player, key: message.key, validUntil: message.validUntil, deadline: message.deadline, signature };
}

async function relayed({ client, onStage, onSent }: SubmitContext, data: Hex): Promise<TransactionReceipt> {
  onStage("saving");
  const hash = await sendToRelay(data);
  onSent?.(hash);
  return confirmed(client, hash);
}

const wasRejected = (error: unknown, ...reasons: string[]) =>
  error instanceof RelayError && error.code === "REJECTED" && reasons.includes(error.reason ?? "");

/** Signs with this device's key. A key turned off elsewhere is forgotten. */
async function withDeviceKey(
  context: SubmitContext,
  forwarder: Address,
  key: DeviceKey,
  data: Hex,
  wrap: (action: Awaited<ReturnType<typeof signKeyAction>>) => Hex,
): Promise<TransactionReceipt> {
  const { client, wallet } = context;
  const attempt = async () => relayed(context, wrap(await signKeyAction(client, forwarder, wallet.player, key, data)));
  try {
    return await attempt();
  } catch (error) {
    if (wasRejected(error, "KeyNotActive")) forgetDeviceKey(forwarder, wallet.player);
    // The node may not have seen this key's last action yet: read the count again.
    if (!wasRejected(error, "InvalidSignature")) throw error;
    await wait(1_500);
    return attempt();
  }
}

/** Approve a new device key and do `data` with it, in one step for the player. */
async function approveKeyAndDo(context: SubmitContext, forwarder: Address, data: Hex): Promise<TransactionReceipt> {
  const { wallet, client } = context;
  const key = createDeviceKey();
  const approval = await signKeyApproval(context, forwarder, key);
  const action = await signKeyAction(client, forwarder, wallet.player, key, data);
  const receipt = await relayed(context, encodeFunctionData({
    abi: focusForwarderAbi, functionName: "approveKeyAndAct", args: [approval, action],
  }));
  saveDeviceKey(forwarder, wallet.player, key);
  return receipt;
}

function explain(error: unknown): unknown {
  if (!(error instanceof RelayError)) return error;
  if (error.code === "REJECTED") return contractError(error.reason ?? "");
  if (error.code === "NOT_VERIFIED") return notVerified();
  if (error.code === "LIMIT_REACHED") return new PlayerError("busy", "You've done a lot today! Please try again later.");
  return new PlayerError("busy", "We can't reach our server right now. Please try again in a few minutes.");
}

// ── What the app calls ────────────────────────────────────────────────────────

export async function submitFreeAction(context: SubmitContext, action: FreeAction): Promise<TransactionReceipt> {
  const { wallet, onStage } = context;
  const forwarder = FORWARDER_ADDRESS;
  if (!forwarder || oldFunctionsOnly(wallet.kind)) return sendDirectly(context, CONTRACT_ADDRESS, encodeLegacyFreeAction(action));

  const data = encodeFreeAction(action);
  if (paysOwnFees(wallet.kind)) return sendDirectly(context, CONTRACT_ADDRESS, data);
  onStage("preparing");
  try {
    const key = loadDeviceKey(forwarder, wallet.player);
    if (key) {
      try {
        return await withDeviceKey(context, forwarder, key, data, (signed) =>
          encodeFunctionData({ abi: focusForwarderAbi, functionName: "act", args: [signed] }));
      } catch (error) {
        if (!wasRejected(error, "KeyNotActive")) throw error;
      }
    }
    return await approveKeyAndDo(context, forwarder, data);
  } catch (error) {
    throw explain(error);
  }
}

/** Does this player act without seeing a wallet popup? */
export const isSilent = (wallet: Pick<PlayerWallet, "kind">): boolean => FORWARDER_ADDRESS !== null && !paysOwnFees(wallet.kind);

/**
 * MiniPay must allow FocusPet to take a payment before it can. Allows exactly the
 * price, never more, so nothing is left approved afterwards.
 */
export async function allowUsdt(context: SubmitContext, price: bigint): Promise<void> {
  const { wallet, client } = context;
  // Not knowing is no reason to stop: allowing it again does no harm.
  const isAllowed = () => client.readContract({
    address: USDT_ADDRESS, abi: erc20Abi, functionName: "allowance", args: [wallet.player, CONTRACT_ADDRESS],
  }).then((allowed) => allowed >= price, () => false);
  if (await whileTapCounts(wallet, isAllowed(), false, 1_000)) return;
  await sendDirectly(context, USDT_ADDRESS, encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [CONTRACT_ADDRESS, price] }), FALLBACK_APPROVE_GAS);
  // The payment is checked before it's sent, maybe by a node that is a moment behind.
  for (let i = 0; i < ALLOWANCE_CHECKS && !(await whileTapCounts(wallet, isAllowed(), false)); i++) await wait(1_000);
}

export async function submitPurchase(context: SubmitContext, purchase: Purchase): Promise<TransactionReceipt> {
  const { wallet } = context;
  if (purchase.currency === "USDT") {
    const encode = FORWARDER_ADDRESS && !oldFunctionsOnly(wallet.kind) ? encodePurchase : encodeLegacyUsdtPurchase;
    return sendDirectly(context, CONTRACT_ADDRESS, encode(purchase, wallet.player));
  }
  const forwarder = FORWARDER_ADDRESS;
  if (!forwarder) throw new PlayerError("unknown", "The shop isn't open here yet.");
  if (paysOwnFees(wallet.kind)) return sendDirectly(context, GDOLLAR_ADDRESS, encodeGoodDollarPayment(purchase, wallet.player));
  context.onStage("preparing");
  try {
    return await buyWithGoodDollars(context, forwarder, purchase);
  } catch (error) {
    throw explain(error);
  }
}

async function buyWithGoodDollars(context: SubmitContext, forwarder: Address, purchase: Purchase, retried = false): Promise<TransactionReceipt> {
  const { wallet, client } = context;
  const key = loadDeviceKey(forwarder, wallet.player) ?? (await approveKeyOnly(context, forwarder));

  const permit = {
    owner: wallet.player,
    value: purchase.price,
    nonce: await client.readContract({ address: GDOLLAR_ADDRESS, abi: [NONCES], functionName: "nonces", args: [wallet.player] }),
    deadline: BigInt(deadline()),
  };
  const { r, s, yParity } = parseSignature(await wallet.signTypedData(goodDollarPermitMessage(permit)));
  const signedPermit = { amount: permit.value, deadline: permit.deadline, v: 27 + yParity, r, s };

  try {
    return await withDeviceKey(context, forwarder, key, encodePurchase(purchase, wallet.player), (action) =>
      encodeFunctionData({ abi: focusForwarderAbi, functionName: "buyWithPermit", args: [action, signedPermit] }));
  } catch (error) {
    if (retried || !wasRejected(error, "KeyNotActive")) throw error;
    return buyWithGoodDollars(context, forwarder, purchase, true);
  }
}

const NONCES = {
  type: "function", name: "nonces", stateMutability: "view",
  inputs: [{ name: "owner", type: "address" }], outputs: [{ name: "", type: "uint256" }],
} as const;

async function approveKeyOnly(context: SubmitContext, forwarder: Address): Promise<DeviceKey> {
  const key = createDeviceKey();
  const approval = await signKeyApproval(context, forwarder, key);
  await relayed(context, encodeFunctionData({ abi: focusForwarderAbi, functionName: "approveKeyWithSignature", args: [approval] }));
  saveDeviceKey(forwarder, context.wallet.player, key);
  return key;
}

/** Turn off every device this player has signed in on, this one included. Only for players we pay for: the others have no keys. */
export async function revokeAllDevices(context: SubmitContext): Promise<void> {
  const forwarder = FORWARDER_ADDRESS;
  if (!forwarder) return;
  const { wallet } = context;
  const data = encodeFunctionData({ abi: focusForwarderAbi, functionName: "revokeKeys" });
  try {
    // Lost keys can only be turned off by an approved one.
    const key = loadDeviceKey(forwarder, wallet.player) ?? (await approveKeyOnly(context, forwarder));
    await withDeviceKey(context, forwarder, key, data, (action) =>
      encodeFunctionData({ abi: focusForwarderAbi, functionName: "act", args: [action] }));
  } catch (error) {
    throw explain(error);
  }
  forgetDeviceKey(forwarder, wallet.player);
}
