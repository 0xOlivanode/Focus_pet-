"use client";

import { useEffect } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Flame, Heart, Share2, Timer } from "lucide-react";
import { PetFigure } from "@/components/pet/PetFigure";
import { ItemPicture } from "@/components/shop/ItemPicture";
import { Button } from "@/components/ui/Button";
import { CountUp } from "@/components/ui/CountUp";
import { Sheet } from "@/components/ui/Sheet";
import { APP_URL } from "@/config/env";
import { prizesBetween } from "@/config/items";
import { celebrate } from "@/lib/celebrate";
import { formatDuration, plural } from "@/lib/format";
import type { Reward } from "@/lib/game/reward";
import type { Look } from "@/lib/game/shop";
import { growthFor } from "@/lib/game/stages";
import { share } from "@/lib/share";
import { useSession } from "@/providers/session";

function Earned({ reward, look, onClose }: { reward: Reward; look: Look; onClose: () => void }) {
  const { player } = useSession();
  const growth = growthFor(reward.totalXp);
  const grew = reward.growth !== null;
  const prizes = prizesBetween(reward.totalXp - reward.xp, reward.totalXp);

  // A new level has had its confetti already.
  useEffect(() => { if (!grew) void celebrate(); }, [grew]);

  const facts = [
    { icon: <Timer size={16} />, value: formatDuration(reward.seconds), label: "focused" },
    { icon: <Flame size={16} />, value: plural(reward.streak, "day"), label: "streak" },
    { icon: <Heart size={16} />, value: `${reward.health}%`, label: "health" },
  ];

  return (
    <div className="flex flex-col items-center text-center">
      <div className="relative flex items-center justify-center pt-4">
        <span aria-hidden className="absolute size-28 rounded-full bg-gold/30 blur-3xl" />
        <motion.div initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 260, damping: 16 }}>
          <PetFigure stage={growth.stage} look={look} className="w-44" />
        </motion.div>
      </div>
      <p className="mt-2 text-sm font-medium text-gold">{grew ? `Now level ${growth.stage.level}: ${growth.stage.name}` : "Session complete"}</p>
      <p className="mt-1 font-outfit text-5xl font-semibold tabular-nums">+<CountUp to={reward.xp} /> <span className="text-2xl text-neutral-400">XP</span></p>

      {prizes.map((item) => (
        <Link key={item.id} href={`/app/shop?aisle=${item.slot}`} onClick={onClose} className="mt-6 flex w-full items-center gap-4 rounded-2xl border border-gold/40 bg-gold/10 p-3 text-left transition hover:border-gold">
          <span className="size-14 shrink-0 overflow-hidden rounded-xl"><ItemPicture item={item} /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-xs text-gold-light">Level reward, free</span>
            <span className="block truncate font-semibold">{item.name}</span>
          </span>
          <span className="shrink-0 pr-1 text-sm font-semibold text-gold-light">Claim</span>
        </Link>
      ))}

      <dl className="mt-6 grid w-full grid-cols-3 gap-2">
        {facts.map((fact) => (
          <div key={fact.label} className="flex flex-col items-center gap-1 rounded-2xl bg-raised px-2 py-3.5">
            <span className="text-gold">{fact.icon}</span>
            <dd className="text-sm font-semibold tabular-nums">{fact.value}</dd>
            <dt className="text-xs text-neutral-500">{fact.label}</dt>
          </div>
        ))}
      </dl>

      {growth.next && (
        <div className="mt-5 w-full">
          <div className="h-1.5 overflow-hidden rounded-full bg-neutral-800">
            <motion.div initial={{ width: 0 }} animate={{ width: `${growth.percent}%` }} transition={{ delay: 0.3, duration: 0.9, ease: [0.16, 1, 0.3, 1] }} className="h-full rounded-full bg-gold" />
          </div>
          <p className="mt-2 text-xs text-neutral-500">{growth.xpToNext.toLocaleString("en-US")} XP until {growth.next.name}</p>
        </div>
      )}
      {player && (
        <Button variant="secondary" icon={<Share2 size={15} />} className="mt-6 w-full" onClick={() => share(`I just focused for ${formatDuration(reward.seconds)} and earned ${reward.xp.toLocaleString("en-US")} XP for my FocusPet.`, `${APP_URL}/share/${player.address}`)}>
          Share
        </Button>
      )}
    </div>
  );
}

export function RewardSheet({ reward, look, onClose }: { reward: Reward | null; look: Look; onClose: () => void }) {
  return (
    <Sheet open={reward !== null} onClose={onClose} title="Session complete" hideTitle>
      {reward && <Earned reward={reward} look={look} onClose={onClose} />}
      <Button className="mt-3 w-full" onClick={onClose}>Done</Button>
    </Sheet>
  );
}
