import { dayStart } from "@/lib/game/history";
import { cronRoute } from "@/server/cron";
import { notifySubscribers } from "@/server/push";
import { streaksAtRisk } from "@/server/subgraph";

export const maxDuration = 60;

/** Every evening: a nudge for players whose streak ends at midnight (UTC). */
export const GET = cronRoute("streak", () => {
  const today = dayStart(Date.now() / 1000);
  return notifySubscribers(async (addresses) => {
    const streaks = await streaksAtRisk(addresses, today);
    return (address) => {
      const streak = streaks.get(address);
      return streak ? { title: `Your ${streak}-day streak ends tonight`, body: "One short session keeps it going.", url: "/app", tag: "streak" } : null;
    };
  });
});
