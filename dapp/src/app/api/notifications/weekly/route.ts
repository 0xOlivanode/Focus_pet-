import { formatDuration, plural } from "@/lib/format";
import { weekStart } from "@/lib/game/leaderboard";
import { cronRoute } from "@/server/cron";
import { notifySubscribers } from "@/server/push";
import { weekOf } from "@/server/subgraph";

export const maxDuration = 60;

/** Every Monday morning: how last week went. */
export const GET = cronRoute("weekly", () => {
  const lastWeek = weekStart(Math.floor(Date.now() / 1000) - 7 * 24 * 60 * 60);
  return notifySubscribers(async (addresses) => {
    const weeks = await weekOf(addresses, lastWeek);
    return (address) => {
      const week = weeks.get(address);
      return week
        ? { title: `You focused for ${formatDuration(week.seconds)} last week`, body: `That's ${plural(week.sessions, "session")}. The leaderboard is open again.`, url: "/app/activities", tag: "weekly" }
        : { title: "New week, clean slate", body: "Everyone is back to zero on the weekly leaderboard.", url: "/app", tag: "weekly" };
    };
  });
});
