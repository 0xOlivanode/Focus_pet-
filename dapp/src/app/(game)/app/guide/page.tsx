import type { Metadata } from "next";
import { Guide } from "@/components/guide/Guide";

export const metadata: Metadata = { title: "How it works", description: "Focus, streaks, levels, power-ups and spirits, explained." };

export default function GuidePage() {
  return <Guide />;
}
