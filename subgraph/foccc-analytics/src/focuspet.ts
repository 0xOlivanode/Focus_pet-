// Everything here comes from events. Nothing calls the contract, which is what
// makes a subgraph slow to index and costly to run.
import { BigInt, Bytes, ethereum } from "@graphprotocol/graph-ts";
import {
  FocusSessionRecorded, NamesUpdated, PetBorn, PetFed, PetMigrated, PetReset, SeasonStarted, UserDeleted,
} from "../generated/FocusPet/FocusPet";
import { DayStat, Global, SeasonResult, User, WeekStat } from "../generated/schema";

const DAY = 86400;
const WEEK = 7 * DAY;
/** 1 January 1970 was a Thursday, so weeks that start on Monday are 3 days ahead. */
const MONDAY = 3 * DAY;
/** Hatching used to record a one-second session. Those aren't real ones. */
const SHORTEST_SESSION = 30;
/** Far above what one session can earn. */
const MOST_XP = BigInt.fromI32(10_000_000);
const GLOBAL_ID = Bytes.fromHexString("0x00");

const dayOf = (at: i32): i32 => (at / DAY) * DAY;
const weekOf = (at: i32): i32 => ((at + MONDAY) / WEEK) * WEEK - MONDAY;
const timeOf = (event: ethereum.Event): i32 => event.block.timestamp.toI32();

function loadGlobal(): Global {
  let all = Global.load(GLOBAL_ID);
  if (all == null) {
    all = new Global(GLOBAL_ID);
    all.players = 0;
    all.sessions = 0;
    all.seconds = BigInt.zero();
    all.season = 1;
    all.seasonStart = 0;
  }
  return all;
}

function startOver(user: User, season: i32): void {
  user.xp = BigInt.zero();
  user.focusTime = BigInt.zero();
  user.streak = 0;
  user.bestStreak = 0;
  user.season = season;
}

function loadUser(address: Bytes, at: i32): User {
  let user = User.load(address);
  if (user == null) {
    user = new User(address);
    user.username = "";
    user.petName = "";
    user.sessions = 0;
    user.bornAt = at;
    user.lastSessionAt = 0;
    user.active = true;
    startOver(user, loadGlobal().season);
  }
  return user;
}

function weekId(address: Bytes, week: i32, season: i32): Bytes {
  return address.concatI32(week / WEEK).concatI32(season);
}

export function handlePetBorn(event: PetBorn): void {
  const all = loadGlobal();
  all.players += 1;
  all.save();

  const user = loadUser(event.params.owner, timeOf(event));
  // Someone who deleted their pet and hatched another one starts from nothing.
  startOver(user, all.season);
  user.bornAt = timeOf(event);
  user.active = true;
  user.previous = null;
  user.save();
}

export function handleFocusSession(event: FocusSessionRecorded): void {
  const at = timeOf(event);
  const user = loadUser(event.params.owner, at);
  user.xp = user.xp.plus(event.params.xpEarned);
  user.focusTime = event.params.newTotalFocusTime;
  user.streak = event.params.streak.toI32();
  if (user.streak > user.bestStreak) user.bestStreak = user.streak;

  // The first contract had no limit on what a caller could claim as a session.
  const counts = event.params.duration.ge(BigInt.fromI32(SHORTEST_SESSION)) && event.params.duration.le(BigInt.fromI32(DAY));
  if (counts) {
    user.lastSessionAt = at;
    user.sessions += 1;
  }
  user.save();
  if (!counts) return;

  const seconds = event.params.duration.toI32();
  // The first contract paid out streams of any length here, and toI32 stops the subgraph when it overflows.
  const xp = event.params.xpEarned.lt(MOST_XP) ? event.params.xpEarned.toI32() : 0;

  const day = dayOf(at);
  const dayId = user.id.concatI32(day / DAY);
  let today = DayStat.load(dayId);
  if (today == null) {
    today = new DayStat(dayId);
    today.user = user.id;
    today.start = day;
    today.seconds = 0;
    today.xp = 0;
    today.sessions = 0;
  }
  today.seconds += seconds;
  today.xp += xp;
  today.sessions += 1;
  today.save();

  const week = weekOf(at);
  const id = weekId(user.id, week, user.season);
  let thisWeek = WeekStat.load(id);
  if (thisWeek == null) {
    thisWeek = new WeekStat(id);
    thisWeek.user = user.id;
    thisWeek.start = week;
    thisWeek.season = user.season;
    thisWeek.seconds = 0;
    thisWeek.xp = 0;
    thisWeek.sessions = 0;
  }
  thisWeek.seconds += seconds;
  thisWeek.xp += xp;
  thisWeek.sessions += 1;
  thisWeek.save();

  const all = loadGlobal();
  all.sessions += 1;
  all.seconds = all.seconds.plus(event.params.duration);
  all.save();
}

/** Follows every session and every change of health, with the exact XP. */
export function handlePetFed(event: PetFed): void {
  const user = User.load(event.params.owner);
  if (user == null || user.xp.equals(event.params.newXp)) return;
  user.xp = event.params.newXp;
  user.save();
}

export function handleNames(event: NamesUpdated): void {
  const user = loadUser(event.params.owner, timeOf(event));
  user.username = event.params.username;
  user.petName = event.params.petName;
  user.save();
}

export function handleUserDeleted(event: UserDeleted): void {
  const user = User.load(event.params.owner);
  if (user == null || !user.active) return;
  user.active = false;
  // Deleted means deleted: their names go too.
  user.username = "";
  user.petName = "";
  user.save();

  const all = loadGlobal();
  all.players -= 1;
  all.save();
}

export function handlePetMigrated(event: PetMigrated): void {
  const from = User.load(event.params.from);
  if (from == null) return;
  const at = timeOf(event);
  const to = loadUser(event.params.to, at);
  to.username = from.username;
  to.petName = from.petName;
  to.xp = from.xp;
  to.focusTime = from.focusTime;
  to.streak = from.streak;
  to.bestStreak = from.bestStreak;
  to.season = from.season;
  to.sessions = from.sessions;
  to.bornAt = from.bornAt;
  to.lastSessionAt = from.lastSessionAt;
  to.active = true;
  to.previous = from.id;
  to.save();

  from.active = false;
  from.username = "";
  from.petName = "";
  from.save();

  // This week's result moves along, or the player would drop off the leaderboard.
  const week = weekOf(at);
  const old = WeekStat.load(weekId(from.id, week, from.season));
  if (old == null) return;
  const moved = new WeekStat(weekId(to.id, week, to.season));
  moved.user = to.id;
  moved.start = week;
  moved.season = old.season;
  moved.seconds = old.seconds;
  moved.xp = old.xp;
  moved.sessions = old.sessions;
  moved.save();
  old.xp = 0;
  old.seconds = 0;
  old.sessions = 0;
  old.save();
}

export function handleSeasonStarted(event: SeasonStarted): void {
  const all = loadGlobal();
  all.season += 1;
  all.seasonStart = event.params.at.toI32();
  all.save();
}

/** The player's first action in a new season. Carries what the pet had before. */
export function handlePetReset(event: PetReset): void {
  const at = timeOf(event);
  const user = loadUser(event.params.owner, at);
  const result = new SeasonResult(user.id.concatI32(user.season));
  result.user = user.id;
  result.season = user.season;
  result.xp = event.params.xp;
  result.focusTime = event.params.focusTime;
  result.bestStreak = event.params.bestStreak.toI32();
  result.at = at;
  result.save();

  startOver(user, loadGlobal().season);
  user.save();
}
