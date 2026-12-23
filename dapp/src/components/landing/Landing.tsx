import { AppLink } from "./AppLink";
import { LegalFooter } from "@/components/layout/LegalFooter";
import { PetFigure } from "@/components/pet/PetFigure";
import { PetScene } from "@/components/pet/PetScene";
import { buttonClass } from "@/components/ui/Button";
import { isOutfit, itemById, type Outfit } from "@/config/items";
import { cn } from "@/lib/cn";
import { formatDuration } from "@/lib/format";
import type { Look } from "@/lib/game/shop";
import { STAGES } from "@/lib/game/stages";

const wearing = (...ids: string[]): Look =>
  Object.fromEntries(ids.map(itemById).filter((item): item is Outfit => !!item && isOutfit(item)).map((item) => [item.slot, item]));

const LOOKS: readonly { level: number; look: Look; className: string; pet: string }[] = [
  { level: 6, look: wearing("v2_scene_rooftop", "v2_snapback", "v2_shards", "v2_panther"), className: "md:col-span-2 h-[24rem] sm:h-[30rem]", pet: "w-72 sm:w-[25rem]" },
  { level: 3, look: wearing("v2_scene_loft", "v2_headphones", "v2_owl"), className: "h-[22rem] sm:h-[30rem]", pet: "w-60 sm:w-72" },
  { level: 5, look: wearing("v2_scene_reef", "v2_aviators", "v2_spirit_fox"), className: "h-[22rem] sm:h-[30rem]", pet: "w-60 sm:w-72" },
  { level: 8, look: wearing("v2_scene_aurora", "v2_crystal", "v2_dragon", "v2_aura_frost"), className: "md:col-span-2 h-[24rem] sm:h-[30rem]", pet: "w-72 sm:w-[25rem]" },
];

const STEPS = [
  ["Pick a time", "Ten minutes or two hours. Say what you're working on, if you like."],
  ["Put the phone down", "Lock it, close the app, forget about it. The clock keeps going."],
  ["Come back to something stronger", "Every second is XP. Show up daily and you earn up to 20% more."],
] as const;

export function Landing({ pets }: { pets: number | null }) {
  return (
    <div className="overflow-x-clip bg-black text-white">
      <header className="absolute inset-x-0 top-0 z-20 mx-auto flex max-w-[90rem] items-center justify-between px-5 py-5 sm:px-10 sm:py-7">
        {/* eslint-disable-next-line @next/next/no-img-element -- an SVG has nothing to optimise */}
        <img src="/focus-pet-logo.svg" alt="FocusPet" width={150} height={48} className="h-auto w-32 sm:w-40" />
        <AppLink className={buttonClass("secondary", "sm")}>Open the app</AppLink>
      </header>

      <main>
        <section className="relative isolate flex min-h-[max(40rem,100svh)] flex-col items-center justify-end overflow-hidden px-5 pb-10 text-center sm:pb-14">
          <div aria-hidden className="absolute inset-0 -z-10 bg-[radial-gradient(60%_50%_at_50%_48%,#7a3d16,#2a1410_55%,#000)]" />
          <h1 className="absolute inset-x-0 top-[13svh] font-anton text-[clamp(6.5rem,31vw,30rem)] leading-[0.86] text-gold-light/95 uppercase">Focus</h1>
          <PetFigure stage={STAGES[9]} className="relative mb-[-3.5rem] w-[min(30rem,92vw,50svh)] drop-shadow-[0_30px_60px_rgba(0,0,0,0.65)] sm:w-[min(44rem,62svh)]" />
          <div className="relative -mx-5 w-[calc(100%+2.5rem)] bg-linear-to-t from-black from-70% to-transparent px-5 pt-16">
            <p className="mx-auto max-w-xl text-2xl font-medium tracking-tight text-balance sm:text-3xl">Put your phone down. Something extraordinary grows.</p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-3">
              <AppLink className={buttonClass("primary", "lg")}>Hatch your pet</AppLink>
              {pets !== null && <p className="text-sm text-neutral-400 tabular-nums">{pets.toLocaleString("en-US")} pets hatched so far</p>}
            </div>
          </div>
        </section>

        <section className="py-20 sm:py-28">
          <div className="mx-auto max-w-[90rem] px-5 sm:px-10">
            <h2 className="max-w-3xl text-4xl font-medium tracking-tight text-balance sm:text-6xl">One egg. Ten forms. All of it earned.</h2>
            <p className="mt-4 max-w-xl text-lg text-neutral-400">The first crack takes three hours of focus. Every form after it asks for more. Nobody gets to the last one by luck.</p>
          </div>
          <ol className="no-scrollbar mt-10 flex snap-x items-end gap-4 overflow-x-auto px-5 pb-2 sm:gap-8 sm:px-10">
            {STAGES.map((stage) => (
              <li key={stage.level} className="shrink-0 snap-center text-center">
                <PetFigure stage={stage} still className="mx-auto" />
                <p className="mt-4 font-anton text-2xl uppercase">{stage.name}</p>
                <p className="text-sm text-neutral-500 tabular-nums">{stage.from ? formatDuration(stage.from) : "Start"}</p>
                <span aria-hidden className="block" style={{ width: `${8.5 + stage.level * 0.95}rem` }} />
              </li>
            ))}
          </ol>
        </section>

        <section className="mx-auto max-w-[90rem] px-5 sm:px-10">
          <h2 className="max-w-3xl text-4xl font-medium tracking-tight text-balance sm:text-6xl">Make it yours</h2>
          <p className="mt-4 max-w-xl text-lg text-neutral-400">Headwear, eyewear, auras, whole worlds, and spirits that only follow people who show up.</p>
          <div className="mt-10 grid gap-4 sm:gap-6 md:grid-cols-3">
            {LOOKS.map(({ level, look, className, pet }) => (
              <PetScene key={level} world={look.scene} className={cn("flex items-end justify-center rounded-[2rem]", className)}>
                <PetFigure stage={STAGES[level - 1]} look={look} className={cn("mb-4", pet)} />
              </PetScene>
            ))}
          </div>
        </section>

        <section className="mx-auto grid max-w-[90rem] gap-12 px-5 py-24 sm:px-10 sm:py-32 lg:grid-cols-2 lg:gap-24">
          <h2 className="font-anton text-[clamp(4rem,11vw,9rem)] leading-[0.92] uppercase">Phone down. Level up.</h2>
          <ol className="self-center">
            {STEPS.map(([title, text]) => (
              <li key={title} className="border-t border-line py-7 last:border-b">
                <h3 className="text-xl font-semibold sm:text-2xl">{title}</h3>
                <p className="mt-2 max-w-md text-lg leading-relaxed text-neutral-400">{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <PetScene world={itemById("v2_scene_forge") as Outfit} className="flex min-h-[38rem] flex-col items-center justify-end px-5 pb-14 text-center">
          <PetFigure stage={STAGES[0]} className="w-56 sm:w-72" />
          <h2 className="mt-4 text-4xl font-medium tracking-tight text-balance sm:text-6xl">Yours is still an egg</h2>
          <p className="mt-3 text-lg text-neutral-300 text-balance">It&apos;s free. Start here with your email or Google, or open it inside Valora or MiniPay.</p>
          <AppLink className={buttonClass("primary", "lg", "mt-7")}>Hatch your pet</AppLink>
        </PetScene>
      </main>
      <LegalFooter />
    </div>
  );
}
