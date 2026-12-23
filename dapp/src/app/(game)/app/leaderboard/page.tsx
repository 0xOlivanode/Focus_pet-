import type { Metadata } from "next";
import { LeaderboardPage } from "@/components/leaderboard/LeaderboardPage";

export const metadata: Metadata = { title: "Leaderboard", description: "Who focused the most this week, and this season." };

export default function Leaderboard() {
  return <LeaderboardPage />;
}
