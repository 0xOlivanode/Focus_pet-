import type { Metadata } from "next";
import Link from "next/link";
import { Page } from "@/components/layout/Page";
import { buttonClass } from "@/components/ui/Button";
import results from "@/config/focus-blitz.json";
import { shortAddress } from "@/lib/format";

export const metadata: Metadata = { title: "Focus Blitz results", description: "The final top 100 of the Focus Blitz, May 2026." };

export default function FocusBlitzPage() {
  return (
    <Page title="Focus Blitz" subtitle="Final results, 4 to 8 May 2026. Thank you to everyone who took part." className="max-w-3xl" aside={<Link href="/app/leaderboard" className={buttonClass("secondary", "sm")}>This week&apos;s leaderboard</Link>}>
      <ol className="divide-y divide-line overflow-hidden rounded-3xl border border-line bg-surface">
        {results.map((entry, i) => (
          <li key={entry.address} className="flex items-center gap-4 px-4 py-3.5 sm:px-6">
            <span className={`w-9 text-center font-anton text-xl tabular-nums ${i < 3 ? "text-gold-light" : "text-neutral-500"}`}>{i + 1}</span>
            <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{entry.username ? `@${entry.username}` : shortAddress(entry.address)}</span><span className="block truncate text-[13px] text-neutral-500">{entry.petName}</span></span>
            <span className="font-semibold tabular-nums">{entry.points.toLocaleString("en-US")}</span>
          </li>
        ))}
      </ol>
    </Page>
  );
}
