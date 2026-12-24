import { decodeFunctionData, encodeFunctionData, isHex, keccak256, size, toFunctionSelector, type Address, type Hex } from "viem";
import { focusForwarderAbi } from "@/config/abi/focus-forwarder";
import { GasError } from "./errors";

/** Far more than any real request: names are at most 64 bytes. */
const MAX_CALL_BYTES = 6_000;
const MAX_ACTION_BYTES = 1_000;

const REVOKE = toFunctionSelector("revokeKeys()");
const FREE_ACTIONS = new Set([
  toFunctionSelector("focusSession(uint256)"),
  toFunctionSelector("hatch(string,string,address)"),
  toFunctionSelector("setNames(string,string)"),
  toFunctionSelector("toggleCosmetic(string)"),
  toFunctionSelector("claimCosmetic(string)"),
  toFunctionSelector("setReferrer(address)"),
  REVOKE,
]);
const BUY = toFunctionSelector("buyWithG(string,address,uint256)");

export interface RelayRequest {
  /** Rebuilt from its decoded parts, so nothing extra can ride along. */
  data: Hex;
  player: Address;
  /** Whether it approves a new device, which is how every new player starts. */
  approvesKey: boolean;
  /** Everything except signing out lost devices, which has to work for anyone. */
  needsVerified: boolean;
  /** The same request always has the same id. */
  id: string;
}

function checkAction(action: { data: Hex }, allowed: (selector: Hex) => boolean) {
  if (size(action.data) > MAX_ACTION_BYTES || !allowed(action.data.slice(0, 10) as Hex)) {
    throw new GasError("INVALID_REQUEST", "action not allowed");
  }
}

/** Accepts only what this server pays for: device-key requests to FocusForwarder. */
export function parseRelayRequest(input: unknown): RelayRequest {
  const raw = (input as { data?: unknown } | null)?.data;
  if (!isHex(raw) || size(raw) > MAX_CALL_BYTES) throw new GasError("INVALID_REQUEST", "bad data");

  let call;
  try {
    call = decodeFunctionData({ abi: focusForwarderAbi, data: raw });
  } catch {
    throw new GasError("INVALID_REQUEST", "unreadable call");
  }

  let player: Address;
  let needsVerified = true;
  switch (call.functionName) {
    case "act":
      checkAction(call.args[0], (s) => FREE_ACTIONS.has(s));
      player = call.args[0].player;
      needsVerified = !call.args[0].data.startsWith(REVOKE);
      break;
    case "approveKeyAndAct":
      checkAction(call.args[1], (s) => FREE_ACTIONS.has(s));
      if (call.args[0].player !== call.args[1].player) throw new GasError("INVALID_REQUEST", "two players");
      player = call.args[0].player;
      break;
    case "approveKeyWithSignature":
      player = call.args[0].player;
      break;
    case "buyWithPermit":
      checkAction(call.args[0], (s) => s === BUY);
      player = call.args[0].player;
      break;
    default:
      throw new GasError("INVALID_REQUEST", "function not allowed");
  }

  const data = encodeFunctionData({ abi: focusForwarderAbi, functionName: call.functionName, args: call.args } as Parameters<typeof encodeFunctionData>[0]);
  const approvesKey = call.functionName === "approveKeyAndAct" || call.functionName === "approveKeyWithSignature";
  return { data, player, approvesKey, needsVerified, id: keccak256(data) };
}
