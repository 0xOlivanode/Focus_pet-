import type { Metadata } from "next";
import { LeaderboardPage } from "@/components/leaderboard/LeaderboardPage";

export const metadata: Metadata = { title: "Leaderboard", description: "Who focused the most this week, and of all time." };

export default function Leaderboard() {
  return <LeaderboardPage />;
}
