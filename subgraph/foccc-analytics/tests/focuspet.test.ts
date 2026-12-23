import { Address, BigInt, ethereum } from "@graphprotocol/graph-ts";
import { afterEach, assert, clearStore, describe, newMockEvent, test } from "matchstick-as/assembly/index";
import { FocusSessionRecorded, NamesUpdated, PetBorn, PetFed, PetMigrated, PetReset, SeasonStarted, UserDeleted } from "../generated/FocusPet/FocusPet";
import {
  handleFocusSession, handleNames, handlePetBorn, handlePetFed, handlePetMigrated, handlePetReset, handleSeasonStarted, handleUserDeleted,
} from "../src/focuspet";

const ANN = Address.fromString("0x00000000000000000000000000000000000000a1");
const BEN = Address.fromString("0x00000000000000000000000000000000000000b2");
const MONDAY = 1767571200; // 5 January 2026
const DAY = 86400;

function at<T extends ethereum.Event>(time: i32, params: ethereum.Value[]): T {
  const event = changetype<T>(newMockEvent());
  event.block.timestamp = BigInt.fromI32(time);
  event.parameters = params.map<ethereum.EventParam>((value) => new ethereum.EventParam("", value));
  return event;
}
const who = (a: Address): ethereum.Value => ethereum.Value.fromAddress(a);
const num = (n: i32): ethereum.Value => ethereum.Value.fromUnsignedBigInt(BigInt.fromI32(n));

function focus(player: Address, time: i32, seconds: i32, xp: i32, total: i32, streak: i32): void {
  handleFocusSession(at<FocusSessionRecorded>(time, [who(player), num(seconds), num(xp), num(total), num(streak), num(100)]));
}
const id = (a: Address, n: i32): string => a.concatI32(n).toHexString();


describe("FocusPet", () => {
  afterEach(() => clearStore());

  test("adds up a day and a week, and starts a new week on Monday", () => {
    handlePetBorn(at<PetBorn>(MONDAY - 10, [who(ANN)]));
    focus(ANN, MONDAY - 5, 60, 60, 60, 1);
    focus(ANN, MONDAY + 5, 600, 700, 660, 2);
    focus(ANN, MONDAY + 6 * DAY, 300, 300, 960, 1);
    handlePetFed(at<PetFed>(MONDAY + 6 * DAY, [who(ANN), num(100), num(1100)]));

    const ann = ANN.toHexString();
    assert.fieldEquals("User", ann, "xp", "1100");
    assert.fieldEquals("User", ann, "focusTime", "960");
    assert.fieldEquals("User", ann, "bestStreak", "2");
    assert.fieldEquals("User", ann, "sessions", "3");
    assert.fieldEquals("DayStat", id(ANN, MONDAY / DAY), "seconds", "600");
    assert.entityCount("DayStat", 3);
    assert.entityCount("WeekStat", 2);
    assert.fieldEquals("Global", "0x00", "seconds", "960");
  });

  test("ignores the one-second session that used to hatch pets, and impossible ones", () => {
    focus(ANN, MONDAY, 1, 1, 1, 1);
    handleFocusSession(at<FocusSessionRecorded>(MONDAY, [who(ANN), num(2000000000), num(2000000000), num(2000000000), num(1), num(100)]));
    assert.entityCount("DayStat", 0);
    assert.fieldEquals("User", ANN.toHexString(), "sessions", "0");
  });

  test("a new season keeps the old result and starts the pet over", () => {
    handlePetBorn(at<PetBorn>(MONDAY, [who(ANN)]));
    focus(ANN, MONDAY + 10, 100, 100, 100, 1);
    handleSeasonStarted(at<SeasonStarted>(MONDAY + 20, [num(MONDAY + 20)]));
    assert.fieldEquals("User", ANN.toHexString(), "season", "1");
    handlePetReset(at<PetReset>(MONDAY + 30, [who(ANN), num(100), num(100), num(4)]));
    focus(ANN, MONDAY + 30, 50, 50, 50, 1);

    assert.fieldEquals("SeasonResult", id(ANN, 1), "xp", "100");
    assert.fieldEquals("SeasonResult", id(ANN, 1), "bestStreak", "4");
    assert.fieldEquals("User", ANN.toHexString(), "season", "2");
    assert.fieldEquals("User", ANN.toHexString(), "xp", "50");
    // The same week, but last season's XP doesn't count for this one.
    assert.entityCount("WeekStat", 2);
    assert.fieldEquals("DayStat", id(ANN, MONDAY / DAY), "xp", "150");
  });

  test("moving a pet takes everything along, and doesn't count twice", () => {
    handlePetBorn(at<PetBorn>(MONDAY, [who(ANN)]));
    handleNames(at<NamesUpdated>(MONDAY, [who(ANN), ethereum.Value.fromString("ann"), ethereum.Value.fromString("Rex")]));
    focus(ANN, MONDAY + 4 * DAY, 100, 100, 100, 3);
    handlePetMigrated(at<PetMigrated>(MONDAY + 4 * DAY, [who(ANN), who(BEN)]));

    assert.fieldEquals("User", BEN.toHexString(), "username", "ann");
    assert.fieldEquals("User", BEN.toHexString(), "xp", "100");
    assert.fieldEquals("User", BEN.toHexString(), "previous", ANN.toHexString());
    assert.fieldEquals("User", ANN.toHexString(), "active", "false");
    assert.fieldEquals("Global", "0x00", "players", "1");
    assert.entityCount("WeekStat", 2);
  });

  test("deleting a pet removes its names", () => {
    handlePetBorn(at<PetBorn>(MONDAY, [who(ANN)]));
    handleNames(at<NamesUpdated>(MONDAY, [who(ANN), ethereum.Value.fromString("ann"), ethereum.Value.fromString("Rex")]));
    handleUserDeleted(at<UserDeleted>(MONDAY, [who(ANN)]));
    assert.fieldEquals("User", ANN.toHexString(), "username", "");
    assert.fieldEquals("Global", "0x00", "players", "0");
  });
});
