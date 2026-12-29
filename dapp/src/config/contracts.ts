import { toDataSuffix } from "@celo/attribution-tags";
import type { Address, Hex } from "viem";

export const CONTRACT_ADDRESS: Address = "0x077AC6fAaE04B64b1CF8586F95D890491Bed04E7";
export const USDT_ADDRESS: Address = "0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e";
/** GoodDollar on Celo. A Superfluid token, so it supports EIP-2612 permits. */
export const GDOLLAR_ADDRESS: Address = "0x62B8B11039FcfE5aB0C56E502b1C372A3d2a9c7A";
/** Gives every verified person their G$ each day. */
export const GDOLLAR_UBI_ADDRESS: Address = "0x43d72Ff17701B2DA814620735C39C620Ce0ea4A1";
/** GoodDollar's own help with network fees: a little CELO for verified people who have none. */
export const GDOLLAR_FAUCET_ADDRESS: Address = "0x4F93Fa058b03953C851eFaA2e4FC5C34afDFAb84";
/** Lets a transaction pay its network fee in USDT (CIP-64). It counts in 18 decimals. */
export const USDT_FEE_CURRENCY: Address = "0x0e2a3e05bc9a16f5292a6170456a710cb89c6f72";
/** The dollars MiniPay holds, as the network takes fees in them: USDT, USDm and USDC. Each counts in 18 decimals here. */
export const FEE_CURRENCIES: readonly Address[] = [
  USDT_FEE_CURRENCY,
  "0x765DE816845861e75A25fCA122bb6898B8B1282a",
  "0x2F25deB3848C207fc8E0c34035B3Ba7fC157602B",
];
/** Added to the end of every transaction, so Celo can credit FocusPet for it. */
export const ATTRIBUTION_SUFFIX: Hex = toDataSuffix("celo_r95pts8c");
