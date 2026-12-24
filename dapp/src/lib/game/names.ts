// Who can have a username. The same rules as setNames in PetRules.sol, so the
// name box can answer while someone types. Saving still asks the contract.
import { isAddressEqual, zeroAddress, type Address } from "viem";

const DAY = 24 * 60 * 60;
const RECENT = 30 * DAY;
const GRACE = 14 * DAY;

/** The contract's rule: 3 to 32 letters, digits or underscores. */
export const isValidUsername = (name: string) => /^[a-z0-9_]{3,32}$/i.test(name);

export interface NameHolder {
  address: Address;
  birthTime: number;
  lastInteraction: number;
}

/**
 * A new season frees the names of people who haven't been back. If they played
 * in the month before it, they get two weeks.
 */
function gaveUpName(holder: NameHolder, seasonStart: number, now: number): boolean {
  if (seasonStart === 0 || holder.birthTime >= seasonStart) return false;
  return holder.lastInteraction + RECENT < seasonStart || now >= seasonStart + GRACE;
}

export function canTakeName(holder: NameHolder, player: Address, seasonStart: number, now: number): boolean {
  return isAddressEqual(holder.address, zeroAddress) || isAddressEqual(holder.address, player) || gaveUpName(holder, seasonStart, now);
}
