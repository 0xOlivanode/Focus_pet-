// The exact messages players sign. They must match FocusForwarder.sol and the
// G$ token, or the contracts reject them.
import type { Address, Hex } from "viem";
import { celo } from "viem/chains";
import { CONTRACT_ADDRESS, GDOLLAR_ADDRESS } from "@/config/contracts";

const forwarderDomain = (forwarder: Address) =>
  ({ name: "FocusPet", version: "1", chainId: celo.id, verifyingContract: forwarder }) as const;

const KEY_APPROVAL_TYPES = {
  KeyApproval: [
    { name: "player", type: "address" },
    { name: "key", type: "address" },
    { name: "validUntil", type: "uint48" },
    { name: "nonce", type: "uint256" },
    { name: "deadline", type: "uint48" },
  ],
} as const;

const KEY_ACTION_TYPES = {
  KeyAction: [
    { name: "player", type: "address" },
    { name: "data", type: "bytes" },
    { name: "nonce", type: "uint256" },
    { name: "deadline", type: "uint48" },
  ],
} as const;

const PERMIT_TYPES = {
  Permit: [
    { name: "owner", type: "address" },
    { name: "spender", type: "address" },
    { name: "value", type: "uint256" },
    { name: "nonce", type: "uint256" },
    { name: "deadline", type: "uint256" },
  ],
} as const;

/** The player's wallet approves a device key. `nonce` is the player's. */
export function keyApprovalMessage(
  forwarder: Address,
  message: { player: Address; key: Address; validUntil: number; nonce: bigint; deadline: number },
) {
  return { domain: forwarderDomain(forwarder), types: KEY_APPROVAL_TYPES, primaryType: "KeyApproval", message } as const;
}

/** A device key asks for one FocusPet call. `nonce` is the key's. */
export function keyActionMessage(
  forwarder: Address,
  message: { player: Address; data: Hex; nonce: bigint; deadline: number },
) {
  return { domain: forwarderDomain(forwarder), types: KEY_ACTION_TYPES, primaryType: "KeyAction", message } as const;
}

/** The player's wallet lets FocusPet take exactly `value` G$ (EIP-2612). */
export function goodDollarPermitMessage(message: { owner: Address; value: bigint; nonce: bigint; deadline: bigint }) {
  return {
    domain: { name: "GoodDollar", version: "1", chainId: celo.id, verifyingContract: GDOLLAR_ADDRESS },
    types: PERMIT_TYPES,
    primaryType: "Permit",
    message: { ...message, spender: CONTRACT_ADDRESS },
  } as const;
}
