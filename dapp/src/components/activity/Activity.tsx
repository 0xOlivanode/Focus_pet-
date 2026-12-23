"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { ChartColumn, CloudOff, Egg } from "lucide-react";
import { Page } from "@/components/layout/Page";
import { Button, buttonClass } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatusCard } from "@/components/ui/StatusCard";
import { useBadges } from "@/hooks/useBadges";
import { useHistory } from "@/hooks/useHistory";
import { useNow } from "@/hooks/useNow";
import { usePet } from "@/hooks/usePet";
import { useStored } from "@/hooks/useStored";
import { cn } from "@/lib/cn";
import { formatDuration, plural } from "@/lib/format";
import { FOCUS_KEYS, tagLabel, toTotals, type FocusTag } from "@/lib/game/focus-tags";
import { lastDays } from "@/lib/game/history";
import { streakNow } from "@/lib/game/pet";
import { usePlayer } from "@/providers/session";
import { BadgeWall } from "./BadgeWall";
import { FocusChart } from "./FocusChart";

const RANGES = [7, 30] as const;

function Card({ title, aside, children, className }: { title: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-[2rem] border border-line bg-surface p-5 sm:p-7", className)}>
      <div className="mb-5 flex min-h-10 items-center justify-between gap-3"><h2 className="text-lg font-semibold">{title}</h2>{aside}</div>
      {children}
    </section>
  );
}

function Breakdown() {
  const totals = toTotals(useStored(FOCUS_KEYS.totals));
  const rows = (Object.entries(totals) as [FocusTag, number][]).sort((a, b) => b[1] - a[1]);
  const most = rows[0]?.[1] ?? 1;
  if (rows.length === 0) return <p className="text-sm leading-relaxed text-neutral-400">Pick Study, Work or anything else before a session, and you&apos;ll see here where your time goes.</p>;
  return (
    <>
      <dl className="space-y-4">
        {rows.map(([tag, seconds]) => (
          <div key={tag}>
            <div className="mb-1.5 flex justify-between text-sm"><dt>{tagLabel(tag)}</dt><dd className="text-neutral-400 tabular-nums">{formatDuration(seconds)}</dd></div>
            <div aria-hidden className="h-2 rounded-full bg-gold" style={{ width: `${Math.max(2, (seconds / most) * 100)}%` }} />
          </div>
        ))}
      </dl>
      <p className="mt-5 text-xs text-neutral-500">Kept on this device only.</p>
    </>
  );
}

export function Activity() {
  const { address } = usePlayer();
  const now = useNow();
  const pet = usePet(address);
  const history = useHistory(address);
  const { badges } = useBadges(address);
  const [range, setRange] = useState<(typeof RANGES)[number]>(7);

  if (pet.data && !pet.data.pet) {
    return <Page title="Activity"><StatusCard icon={<Egg size={22} />} title="Hatch your pet first" action={<Link href="/app" className={buttonClass()}>Get my egg</Link>}>Your sessions, streaks and badges will show up here.</StatusCard></Page>;
  }
  if (!pet.data && pet.isError) {
    return <Page title="Activity"><StatusCard tone="error" icon={<CloudOff size={22} />} title="Couldn't load your activity" action={<Button loading={pet.isFetching} onClick={() => void pet.refetch()}>Try again</Button>}>The network didn&apos;t answer.</StatusCard></Page>;
  }

  const record = pet.data?.pet;
  const facts = record && [
    { label: "Focused this season", value: formatDuration(record.totalFocusTime) },
    { label: "Streak", value: plural(streakNow(record, now), "day") },
    { label: "Best streak", value: plural(record.bestStreak, "day") },
    { label: "Sessions, all time", value: history.data ? history.data.sessions.toLocaleString("en-US") : "–" },
  ];
  const earned = badges?.filter((b) => b.earned).length;

  return (
    <Page title="Activity">
      <dl className="mb-6 grid grid-cols-2 gap-y-6 rounded-[2rem] border border-line bg-surface px-5 py-6 sm:px-7 lg:grid-cols-4">
        {facts ? facts.map(({ label, value }) => <div key={label}><dd className="font-outfit text-2xl font-semibold tabular-nums sm:text-3xl">{value}</dd><dt className="mt-0.5 text-sm text-neutral-400">{label}</dt></div>)
          : [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-14 w-28" />)}
      </dl>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.7fr_1fr]">
        <Card title="Focus time" aside={
          <div className="flex rounded-full bg-raised p-1">{RANGES.map((days) => <button key={days} type="button" aria-pressed={range === days} onClick={() => setRange(days)} className={cn("min-h-9 whitespace-nowrap rounded-full px-3.5 text-xs font-semibold transition", range === days ? "bg-white text-black" : "text-neutral-400")}>{days} days</button>)}</div>
        }>
          {history.data && now ? <FocusChart key={range} days={lastDays(history.data, range, now)} />
            : history.isError ? <StatusCard className="border-0 py-6" tone="error" icon={<ChartColumn size={22} />} title="Couldn't load your days" action={<Button size="sm" loading={history.isFetching} onClick={() => void history.refetch()}>Try again</Button>}>Your sessions are safe.</StatusCard>
            : <Skeleton className="h-64" />}
        </Card>
        <Card title="Where it went"><Breakdown /></Card>
      </div>
      <Card title="Badges" className="mt-6" aside={badges && <span className="text-sm text-neutral-400 tabular-nums">{earned} of {badges.length}</span>}>
        {badges ? <BadgeWall badges={badges} /> : <div className="grid grid-cols-3 gap-4 min-[480px]:grid-cols-4 lg:grid-cols-6">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="aspect-square rounded-full" />)}</div>}
      </Card>
    </Page>
  );
}
