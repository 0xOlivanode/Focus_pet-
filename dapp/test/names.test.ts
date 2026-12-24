import { zeroAddress } from "viem";
import { describe, expect, it } from "vitest";
import { canTakeName, isValidUsername } from "@/lib/game/names";

const ME = "0x00000000000000000000000000000000000000aa";
const HOLDER = "0x00000000000000000000000000000000000000bb";
const DAY = 86_400;
const SEASON = 1_800_000_000;
const holder = (lastInteraction: number, birthTime = SEASON - 200 * DAY) => ({ address: HOLDER, birthTime, lastInteraction }) as const;

describe("usernames", () => {
  it("free or already yours", () => {
    expect(canTakeName({ address: zeroAddress, birthTime: 0, lastInteraction: 0 }, ME, 0, SEASON)).toBe(true);
    expect(canTakeName({ ...holder(SEASON), address: ME }, ME, 0, SEASON)).toBe(true);
  });
  it("stay taken until a season starts", () => expect(canTakeName(holder(5), ME, 0, SEASON)).toBe(false));
  it("of people long gone are up for grabs once it does", () => {
    expect(canTakeName(holder(SEASON - 31 * DAY), ME, SEASON, SEASON + 1)).toBe(true);
  });
  it("of recent players are kept for two weeks", () => {
    expect(canTakeName(holder(SEASON - 29 * DAY), ME, SEASON, SEASON + 14 * DAY - 1)).toBe(false);
    expect(canTakeName(holder(SEASON - 29 * DAY), ME, SEASON, SEASON + 14 * DAY)).toBe(true);
  });
  it("of anyone who has joined the season are safe", () => {
    expect(canTakeName(holder(SEASON + 5, SEASON), ME, SEASON, SEASON + 300 * DAY)).toBe(false);
  });
  it("need 3 to 32 letters, digits or underscores", () => {
    for (const good of ["abc", "A_1", "x".repeat(32)]) expect(isValidUsername(good)).toBe(true);
    for (const bad of ["ab", "a b c", "é_é", "x".repeat(33)]) expect(isValidUsername(bad)).toBe(false);
  });
});
