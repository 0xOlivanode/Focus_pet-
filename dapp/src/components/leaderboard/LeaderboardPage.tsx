"use client";

import { useState } from "react";
import Link from "next/link";
import { CloudOff, Search, Trophy } from "lucide-react";
import { Page } from "@/components/layout/Page";
import { Button, buttonClass } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatusCard } from "@/components/ui/StatusCard";
import { useLeaderboard } from "@/hooks/useLeaderboard";
import { useNow } from "@/hooks/useNow";
import { cn } from "@/lib/cn";
import { formatDuration, shortAddress } from "@/lib/format";
import { weekEnd, type Period, type Rank } from "@/lib/game/leaderboard";
import { stageFor } from "@/lib/game/stages";
import { useSession } from "@/providers/session";

type Placed = Rank & { place: number };

const nameOf = (rank: Rank) => (rank.username ? `@${rank.username}` : shortAddress(rank.address));

function daysLeft(seconds: number): string {
  const hours = Math.max(1, Math.ceil(seconds / 3600));
  return hours > 48 ? `${Math.ceil(hours / 24)} days` : `${hours}h`;
}

/** The best three, on steps. */
function Podium({ ranks, me }: { ranks: Placed[]; me?: string }) {
  const steps = [
    { rank: ranks[1], step: "h-20 sm:h-24", pet: "w-24 sm:w-36", tone: "from-neutral-400/25" },
    { rank: ranks[0], step: "h-28 sm:h-36", pet: "w-32 sm:w-48", tone: "from-gold/45" },
    { rank: ranks[2], step: "h-14 sm:h-16", pet: "w-24 sm:w-36", tone: "from-orange-800/45" },
  ];
  return (
    <ol className="mb-6 grid grid-cols-3 items-end gap-2 rounded-[2rem] border border-line bg-[radial-gradient(70%_70%_at_50%_35%,#3a2415,#111_75%)] px-3 pt-6 sm:gap-4 sm:px-10">
      {steps.map(({ rank, step, pet, tone }) => {
        const stage = stageFor(rank.totalXp);
        return (
          <li key={rank.place} style={{ order: rank.place === 1 ? 1 : rank.place === 2 ? 0 : 2 }} className="flex min-w-0 flex-col items-center text-center">
            {/* eslint-disable-next-line @next/next/no-img-element -- already the right size */}
            <img src={stage.image} alt={stage.name} className={cn("object-contain", pet)} />
            <p className={cn("mt-2 w-full truncate text-sm font-semibold sm:text-base", rank.address === me && "text-gold-light")}>{nameOf(rank)}</p>
            <p className="text-xs text-neutral-400 tabular-nums sm:text-sm">{rank.xp.toLocaleString("en-US")} XP</p>
            <div className={cn("mt-3 flex w-full justify-center rounded-t-2xl bg-linear-to-b to-transparent pt-3 font-anton text-3xl sm:text-5xl", step, tone)}>{rank.place}</div>
          </li>
        );
      })}
    </ol>
  );
}

function Row({ rank, mine }: { rank: Placed; mine: boolean }) {
  const stage = stageFor(rank.totalXp);
  return (
    <li className={cn("flex items-center gap-3 px-4 py-2.5 sm:gap-5 sm:px-6", mine && "bg-gold/10")}>
      <span className="w-8 shrink-0 text-center font-anton text-lg text-neutral-400 tabular-nums">{rank.place}</span>
      {/* eslint-disable-next-line @next/next/no-img-element -- already the right size */}
      <img src={stage.image} alt="" loading="lazy" className="size-12 shrink-0 object-contain sm:size-14" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{nameOf(rank)}{mine && <span className="ml-2 text-xs font-medium text-gold-light">You</span>}</p>
        <p className="truncate text-[13px] text-neutral-500">{stage.name} · level {stage.level}</p>
      </div>
      <div className="shrink-0 text-right tabular-nums">
        <p className="font-semibold">{rank.xp.toLocaleString("en-US")} <span className="text-xs font-normal text-neutral-500">XP</span></p>
        <p className="text-[13px] text-neutral-500">{formatDuration(rank.seconds)}</p>
      </div>
    </li>
  );
}

export function LeaderboardPage() {
  const { player } = useSession();
  const now = useNow();
  const [period, setPeriod] = useState<Period>("week");
  const [search, setSearch] = useState("");
  const { data, isError, isFetching, isPlaceholderData, refetch } = useLeaderboard(period);

  const me = player?.address.toLowerCase();
  const ranks: Placed[] | undefined = data?.ranks.map((rank, i) => ({ ...rank, place: i + 1 }));
  const wanted = search.trim().toLowerCase().replace(/^@/, "");
  const found = wanted ? ranks?.filter((r) => [r.username, r.petName, r.address].some((x) => x.toLowerCase().includes(wanted))) : ranks;
  const podium = !wanted && ranks && ranks.length >= 3;
  const mine = ranks?.find((rank) => rank.address === me);
  const last = ranks?.at(-1);

  return (
    <Page
      title="Leaderboard"
      subtitle={period === "week" ? (now ? `Starts again in ${daysLeft(weekEnd(now) - now)}` : "Starts again every Monday") : data ? `Season ${data.season}` : "This season"}
      className="max-w-4xl"
      aside={
        <div className="grid grid-cols-2 rounded-full bg-surface p-1 sm:w-64">
          {([["week", "This week"], ["season", "Season"]] as const).map(([id, label]) => <button key={id} type="button" aria-pressed={period === id} onClick={() => setPeriod(id)} className={cn("min-h-11 rounded-full text-sm font-semibold transition", period === id ? "bg-white text-black" : "text-neutral-400 hover:text-white")}>{label}</button>)}
        </div>
      }
    >
      {!ranks ? (
        isError ? <StatusCard tone="error" icon={<CloudOff size={22} />} title="Couldn't load the leaderboard" action={<Button loading={isFetching} onClick={() => void refetch()}>Try again</Button>}>The scores are safe. This page just can&apos;t reach them right now.</StatusCard>
          : <div role="status" aria-label="Loading"><Skeleton className="mb-6 h-72 rounded-[2rem]" /><div className="space-y-2">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-16" />)}</div></div>
      ) : ranks.length === 0 ? (
        <StatusCard icon={<Trophy size={22} />} title="First place is open" action={<Link href="/app" className={buttonClass()}>Start focusing</Link>}>Nobody has finished a session yet. One is enough to lead.</StatusCard>
      ) : (
        <div className={cn("transition-opacity", isPlaceholderData && "opacity-50")}>
          {podium && <Podium ranks={ranks} me={me} />}
          {ranks.length > 10 && (
            <label className="mb-4 flex h-12 items-center gap-3 rounded-full border border-line bg-surface px-5 transition-colors focus-within:border-neutral-500">
              <Search size={16} className="text-neutral-500" aria-hidden />
              <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Find someone in the top 100" aria-label="Find a player" className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-neutral-500" />
            </label>
          )}
          {me && !mine && !wanted && last && <p className="mb-4 rounded-2xl bg-raised px-5 py-3.5 text-sm text-neutral-300">{ranks.length < 100 ? "You're not on the board yet. Finish a session to join it." : `You're not in the top 100 yet. It starts at ${last.xp.toLocaleString("en-US")} XP.`}</p>}
          {mine && !wanted && mine.place > 3 && <ol className="mb-4 overflow-hidden rounded-3xl border border-gold/40"><Row rank={mine} mine /></ol>}
          {found?.length === 0 ? (
            <StatusCard icon={<Search size={22} />} title="Nobody by that name" action={<Button variant="secondary" onClick={() => setSearch("")}>Clear</Button>}>Only the top 100 are searched.</StatusCard>
          ) : (
            <ol className="divide-y divide-line overflow-hidden rounded-3xl border border-line bg-surface empty:hidden">
              {(podium ? ranks.slice(3) : found)?.map((rank) => <Row key={rank.address} rank={rank} mine={rank.address === me} />)}
            </ol>
          )}
        </div>
      )}
      <p className="mt-8 text-center text-sm text-neutral-500">Looking for the Focus Blitz? <Link href="/app/competition" className="text-neutral-300 underline underline-offset-4 hover:text-white">See the final results</Link></p>
    </Page>
  );
}
