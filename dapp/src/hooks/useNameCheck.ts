"use client";

import { useEffect, useState } from "react";
import { useReadContract } from "wagmi";
import { isAddressEqual, zeroAddress, type Address } from "viem";
import { focusPetAbi } from "@/config/abi/focus-pet";
import { CONTRACT_ADDRESS } from "@/config/contracts";

export type NameState = "empty" | "invalid" | "checking" | "free" | "taken" | "unknown";

const TYPING_MS = 350;
/** The contract's rule: 3 to 32 letters, digits or underscores. */
export const isValidUsername = (name: string) => /^[a-z0-9_]{3,32}$/i.test(name);

/** Whether a username can be had. "unknown" when the network didn't answer; saving still checks. */
export function useNameCheck(name: string, player: Address): NameState {
  const [settled, setSettled] = useState(name);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(name), TYPING_MS);
    return () => clearTimeout(timer);
  }, [name]);

  const valid = isValidUsername(name);
  const { data: holder, isError } = useReadContract({
    address: CONTRACT_ADDRESS, abi: focusPetAbi, functionName: "usernameToAddress",
    args: [settled.toLowerCase()], // every spelling reserves the small one
    query: { enabled: valid && settled === name, staleTime: 10_000 },
  });
  if (!name) return "empty";
  if (!valid) return "invalid";
  if (isError) return "unknown";
  if (settled !== name || holder === undefined) return "checking";
  return isAddressEqual(holder, zeroAddress) || isAddressEqual(holder, player) ? "free" : "taken";
}
