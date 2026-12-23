import "server-only";
import type { DayTotal, History } from "@/lib/game/history";
import { weekStart, type Leaderboard, type Period } from "@/lib/game/leaderboard";
import type { PastSeason } from "@/lib/game/pet";

const TIMEOUT_MS = 8_000;
/** How many moves between wallets to follow back. */
const MAX_MOVES = 5;
const DAYS_KEPT = 366;
export const BOARD_SIZE = 100;
/** The most ids one query may ask for. */
export const IDS_PER_QUERY = 500;

/** Asks the subgraph (subgraph/foccc-analytics). Only the server does, so answers can be cached for everyone. */
async function ask<T>(query: string, variables: Record<string, unknown>): Promise<T> {
  const url = process.env.SUBGRAPH_URL ?? process.env.NEXT_PUBLIC_SUBGRAPH_URL;
  if (!url) throw new Error("SUBGRAPH_URL is not set");
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Subgraph: ${response.status}`);
  const { data, errors } = (await response.json()) as { data?: T; errors?: { message: string }[] };
  if (errors?.length || !data) throw new Error(`Subgraph: ${errors?.[0]?.message ?? "no data"}`);
  return data;
}

// ── One player ────────────────────────────────────────────────────────────────

const PLAYER = /* GraphQL */ `
  query Player($id: Bytes!, $days: Int!) {
    user(id: $id) { sessions previous }
    dayStats(where: { user: $id }, orderBy: start, orderDirection: desc, first: $days) { start seconds xp sessions }
    seasonResults(where: { user: $id }, orderBy: season, orderDirection: desc, first: 50) { xp focusTime bestStreak }
  }
`;

interface PlayerData {
  user: { sessions: number; previous: string | null } | null;
  dayStats: DayTotal[];
  seasonResults: { xp: string; focusTime: string; bestStreak: number }[];
}

export async function playerHistory(address: string): Promise<History> {
  const days = new Map<number, DayTotal>();
  const seasons: PastSeason[] = [];
  let sessions = 0;

  // A pet that moved left its days with the old wallet.
  const seen = new Set<string>();
  let id: string | null = address.toLowerCase();
  while (id && !seen.has(id) && seen.size <= MAX_MOVES) {
    seen.add(id);
    const { user, dayStats, seasonResults }: PlayerData = await ask<PlayerData>(PLAYER, { id, days: DAYS_KEPT });
    if (seen.size === 1) sessions = user?.sessions ?? 0; // the count moves along
    for (const day of dayStats) {
      const sum = days.get(day.start);
      days.set(day.start, sum ? { start: day.start, seconds: sum.seconds + day.seconds, xp: sum.xp + day.xp, sessions: sum.sessions + day.sessions } : day);
    }
    seasons.push(...seasonResults.map((s) => ({ xp: Number(s.xp), focusTime: Number(s.focusTime), bestStreak: s.bestStreak })));
    id = user?.previous ?? null;
  }
  return { days: [...days.values()].sort((a, b) => a.start - b.start), sessions, seasons };
}

// ── The leaderboard ───────────────────────────────────────────────────────────

const SEASON = /* GraphQL */ `{ global(id: "0x00") { season } }`;

const SEASON_BOARD = /* GraphQL */ `
  query SeasonBoard($season: Int!, $first: Int!) {
    users(where: { season: $season, active: true, xp_gt: 0 }, orderBy: xp, orderDirection: desc, first: $first) {
      id username petName xp focusTime
    }
  }
`;

const WEEK_BOARD = /* GraphQL */ `
  query WeekBoard($season: Int!, $start: Int!, $first: Int!) {
    weekStats(where: { season: $season, start: $start, xp_gt: 0 }, orderBy: xp, orderDirection: desc, first: $first) {
      xp seconds user { id username petName xp }
    }
  }
`;

interface UserData { id: string; username: string; petName: string; xp: string }

export async function leaderboard(period: Period): Promise<Leaderboard> {
  const { global } = await ask<{ global: { season: number } | null }>(SEASON, {});
  const season = global?.season ?? 1;
  const first = BOARD_SIZE;
  if (period === "season") {
    const { users } = await ask<{ users: (UserData & { focusTime: string })[] }>(SEASON_BOARD, { season, first });
    return {
      season,
      ranks: users.map((u) => ({ address: u.id, username: u.username, petName: u.petName, xp: Number(u.xp), seconds: Number(u.focusTime), totalXp: Number(u.xp) })),
    };
  }
  const start = weekStart(Math.floor(Date.now() / 1000));
  const { weekStats } = await ask<{ weekStats: { xp: number; seconds: number; user: UserData }[] }>(WEEK_BOARD, { season, start, first });
  return {
    season,
    ranks: weekStats.map(({ xp, seconds, user }) => ({ address: user.id, username: user.username, petName: user.petName, xp, seconds, totalXp: Number(user.xp) })),
  };
}

// ── For notifications ─────────────────────────────────────────────────────────

const AT_RISK = /* GraphQL */ `
  query AtRisk($ids: [Bytes!]!, $from: Int!, $to: Int!) {
    users(where: { id_in: $ids, active: true, streak_gt: 1, lastSessionAt_gte: $from, lastSessionAt_lt: $to }, first: 1000) { id streak }
  }
`;

/** The streaks that end tonight: focused yesterday, but not yet today. */
export async function streaksAtRisk(ids: string[], todayStart: number): Promise<Map<string, number>> {
  const { users } = await ask<{ users: { id: string; streak: number }[] }>(AT_RISK, { ids, from: todayStart - 86_400, to: todayStart });
  return new Map(users.map((u) => [u.id, u.streak]));
}

const WEEK_OF = /* GraphQL */ `
  query WeekOf($ids: [Bytes!]!, $start: Int!) {
    weekStats(where: { user_in: $ids, start: $start }, first: 1000) { seconds sessions user { id } }
  }
`;

export async function weekOf(ids: string[], start: number): Promise<Map<string, { seconds: number; sessions: number }>> {
  const { weekStats } = await ask<{ weekStats: { seconds: number; sessions: number; user: { id: string } }[] }>(WEEK_OF, { ids, start });
  const weeks = new Map<string, { seconds: number; sessions: number }>();
  // Two records when a season began during the week.
  for (const { seconds, sessions, user } of weekStats) {
    const sum = weeks.get(user.id);
    weeks.set(user.id, { seconds: seconds + (sum?.seconds ?? 0), sessions: sessions + (sum?.sessions ?? 0) });
  }
  return weeks;
}
