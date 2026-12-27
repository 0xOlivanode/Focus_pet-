"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { Page } from "@/components/layout/Page";
import { buttonClass } from "@/components/ui/Button";
import { CARE, OUTFITS, SPIRIT_LORE } from "@/config/items";
import { STAGES } from "@/lib/game/stages";
import { useSession } from "@/providers/session";

function Chapter({ title, children, picture }: { title: string; children: ReactNode; picture: ReactNode }) {
  return (
    <section className="grid grid-cols-1 items-center gap-6 border-t border-line py-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] md:gap-14 md:py-14">
      <div className="flex min-h-40 items-center justify-center">{picture}</div>
      <div className="space-y-3 leading-relaxed text-neutral-300 md:order-first">
        <h2 className="mb-4 text-2xl font-semibold text-white text-balance sm:text-3xl">{title}</h2>
        {children}
      </div>
    </section>
  );
}

const Art = ({ src, className }: { src: string; className?: string }) => (
  // eslint-disable-next-line @next/next/no-img-element -- already the right size
  <img src={src} alt="" loading="lazy" className={className} />
);

const spirits = OUTFITS.filter((item) => item.slot === "spirit");
const pick = (id: string) => CARE.find((item) => item.id === id)!;

export function Guide() {
  const { player, inMiniPay } = useSession();
  const dollars = inMiniPay || player?.currency === "USDT";
  return (
    <Page title="How it works" className="max-w-5xl">
      <p className="mb-10 max-w-2xl text-lg leading-relaxed text-neutral-300">You focus, your pet grows. That&apos;s the whole game. The rest is here for when you want it.</p>

      <Chapter title="Focus and earn XP" picture={<Art src="/badges/stopwatch.webp" className="w-44" />}>
        <p>Pick a time, press start and put your phone down. You can lock it or close the app. The clock keeps going.</p>
        <p>Every second is worth about 1 XP. Sessions run from 30 seconds to 2 hours. If you stop early, you can still save the time you did.</p>
      </Chapter>

      <Chapter title="Ten forms, one pet" picture={<div className="flex items-end">{[1, 4, 9].map((i) => <Art key={i} src={STAGES[i].image} className={i === 9 ? "z-10 -ml-6 w-40 lg:w-52" : "-ml-4 w-24 lg:w-32"} />)}</div>}>
        <p>Your egg cracks after about three hours of focus, and your pet changes nine times. Every form takes longer than the one before. {STAGES[9].name}, the last one, takes well over a thousand hours.</p>
        <p>It&apos;s meant to be hard. You&apos;ll live in each form for a while, and everyone who sees it knows what it took. New levels unlock new gear too.</p>
      </Chapter>

      <Chapter title="Come back every day" picture={<Art src="/badges/two-flames.webp" className="w-44" />}>
        <p>One session a day keeps your streak. Each day adds 5% more XP, up to 20%. Days start at midnight UTC.</p>
        <p>A streak shield covers for you when you miss, up to seven days. If a streak breaks, you have three days from your next session to repair it.</p>
      </Chapter>

      <Chapter title="Look after its health" picture={<div className="flex gap-4"><Art src={pick("FOOD").image!} className="w-28" /><Art src={pick("SUPER_FOOD").image!} className="w-28" /></div>}>
        <p>Health drops 10% for every day away. A session gives back 5%, and food does the rest.</p>
        <p>Watch the sky. Below 80% it clouds over, then the wind picks up, then it rains. Under 20% there&apos;s a storm. If it&apos;s sealed in ice, its health is frozen and it&apos;s safe.</p>
        <p>At zero, your pet turns to stone with one ember still glowing. You never lose XP or items. Keep focusing to bring it back slowly, or wake it with an elixir.</p>
      </Chapter>

      <Chapter title="Power-ups" picture={<div className="flex gap-3"><Art src={pick("ENERGY_DRINK").image!} className="w-24" /><Art src={pick(dollars ? "SUPER_FOOD" : "v2_pw_cryo").image!} className="w-24" /><Art src={pick("SHIELD").image!} className="w-24" /></div>}>
        {dollars ? <p>Food brings back health, Overdrive doubles your XP for a day, and a shield guards your streak.</p> : <p>Overdrive and Fusion Core double your XP. The Cryo Pod freezes your pet&apos;s health while you&apos;re away. Time Out does that and guards your streak as well.</p>}
        <p>They add up: buying a second one makes the first last longer.</p>
      </Chapter>

      <Chapter title="Spirits" picture={<div className="flex items-end gap-2">{spirits.slice(-3).map((spirit) => <Art key={spirit.id} src={spirit.image!} className="w-24 lg:w-28" />)}</div>}>
        <p>{SPIRIT_LORE}</p>
        <p>A spirit adds 3% to 10% to the XP you earn. One can be at your pet&apos;s side at a time.</p>
      </Chapter>

      <Chapter title="Paying for things" picture={<Art src="/badges/chest.webp" className="w-44" />}>
        {dollars
          ? <p>Prices are in dollars, paid with USDT from your MiniPay balance. MiniPay adds a small network fee each time you save something, usually less than a cent.</p>
          : <p>Prices are in GoodDollars (G$), which you can claim for free every day, right here in the app. Part of each purchase goes to the fund that pays everyone&apos;s G$. {player?.kind === "valora" ? "Valora adds a small network fee each time you save something, so keep a little CELO or a few cents in dollars there." : "If you sign in by email or Google, we cover the network fees. With your own wallet, you pay them, so keep a little CELO in it."} In MiniPay, prices are in dollars.</p>}
        <p>You never have to buy anything. Plenty of gear, including some of the best, can only be earned.</p>
      </Chapter>

      <Chapter title="Play with friends" picture={<Art src="/items/shield-trio.webp" className="w-40" />}>
        {!dollars && <p>Invite someone from the home page. When they reach a 3-day streak, you both get a shield.</p>}
        <p>The weekly leaderboard starts again every Monday, so anyone can win it.</p>
      </Chapter>

      <div className="border-t border-line pt-10 text-center"><Link href="/app" className={buttonClass("primary", "lg")}>Start focusing</Link></div>
    </Page>
  );
}
