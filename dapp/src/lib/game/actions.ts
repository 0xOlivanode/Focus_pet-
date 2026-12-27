// Everything a player can do in the contract, and the call each one becomes.
import { isOutfit, type ShopItem } from "@/config/items";
import { encodeAbiParameters, encodeFunctionData, parseAbi, zeroAddress, type Address, type Hex } from "viem";
import { focusPetAbi } from "@/config/abi/focus-pet";
import { CONTRACT_ADDRESS } from "@/config/contracts";

/** Actions a device key may sign for. None of them costs anything. */
export type FreeAction =
  | { type: "session"; seconds: number }
  | { type: "hatch"; referrer?: Address }
  | { type: "names"; username: string; petName: string }
  | { type: "toggle"; itemId: string }
  | { type: "claim"; itemId: string };

export type Currency = "G$" | "USDT";

export interface Purchase {
  itemId: string;
  /** What the player agreed to pay, in the currency's smallest unit. */
  price: bigint;
  currency: Currency;
}

/** The contract refuses sessions outside these limits. */
export const MIN_SESSION_SECONDS = 30;
export const MAX_SESSION_SECONDS = 2 * 60 * 60;

export function encodeFreeAction(action: FreeAction): Hex {
  switch (action.type) {
    case "session":
      return encodeFunctionData({ abi: focusPetAbi, functionName: "focusSession", args: [BigInt(action.seconds)] });
    case "hatch":
      return encodeFunctionData({ abi: focusPetAbi, functionName: "hatch", args: ["", "", action.referrer ?? zeroAddress] });
    case "names":
      return encodeFunctionData({ abi: focusPetAbi, functionName: "setNames", args: [action.username, action.petName] });
    case "toggle":
      return encodeFunctionData({ abi: focusPetAbi, functionName: "toggleCosmetic", args: [action.itemId] });
    case "claim":
      return encodeFunctionData({ abi: focusPetAbi, functionName: "claimCosmetic", args: [action.itemId] });
  }
}

/** The same actions on the contract as it was before the upgrade. */
export function encodeLegacyFreeAction(action: FreeAction): Hex {
  // It has no hatch(): a first, one-second session creates the pet.
  if (action.type === "hatch") return encodeFreeAction({ type: "session", seconds: 1 });
  return encodeFreeAction(action);
}

/** `player` is always the one who receives the item. */
export function encodePurchase(purchase: Purchase, player: Address): Hex {
  return encodeFunctionData({
    abi: focusPetAbi,
    functionName: purchase.currency === "G$" ? "buyWithG" : "buyWithUSDT",
    args: [purchase.itemId, player, purchase.price],
  });
}

const PAY_AND_CALL = parseAbi(["function transferAndCall(address to, uint256 amount, bytes data) returns (bool)"]);

/** Paying in G$ in one transaction, sent to the G$ token: it tells FocusPet what the money is for. */
export function encodeGoodDollarPayment({ itemId, price }: Purchase, player: Address): Hex {
  const order = encodeAbiParameters([{ type: "string" }, { type: "address" }], [itemId, player]);
  return encodeFunctionData({ abi: PAY_AND_CALL, functionName: "transferAndCall", args: [CONTRACT_ADDRESS, price, order] });
}

const LEGACY_USDT_PURCHASES = {
  FOOD: "buyFoodWithUSDT",
  SUPER_FOOD: "buySuperFoodWithUSDT",
  ENERGY_DRINK: "buyEnergyDrinkWithUSDT",
  SHIELD: "buyShieldWithUSDT",
  REVIVE: "revivePetWithUSDT",
} as const;

/** The old functions sell outfits and the first power-ups. Nothing else can be bought through them. */
export const hasOldFunction = (item: ShopItem): boolean => isOutfit(item) || item.id in LEGACY_USDT_PURCHASES;

export function encodeLegacyUsdtPurchase({ itemId, price }: Purchase): Hex {
  if (itemId in LEGACY_USDT_PURCHASES) {
    const functionName = LEGACY_USDT_PURCHASES[itemId as keyof typeof LEGACY_USDT_PURCHASES];
    return encodeFunctionData({ abi: focusPetAbi, functionName });
  }
  return encodeFunctionData({ abi: focusPetAbi, functionName: "buyCosmeticWithUSDT", args: [itemId, price] });
}
