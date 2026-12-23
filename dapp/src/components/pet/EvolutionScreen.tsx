"use client";

// A pet reaching a new level. It charges up, its shape flickers between what it
// was and what it will be, and it bursts out as something new. A tap skips ahead,
// and players who prefer less motion go straight to the result.
import { useEffect, useState, type CSSProperties } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Button } from "@/components/ui/Button";
import { celebrate } from "@/lib/celebrate";
import { cn } from "@/lib/cn";
import type { Evolution } from "@/lib/game/reward";
import type { Look } from "@/lib/game/shop";
import { play } from "@/lib/sound";
import css from "./Evolution.module.css";
import { PetFigure } from "./PetFigure";

type Phase = "charge" | "flicker" | "reveal";
const CHARGE_MS = 1_900;
const FLICKER_MS = 1_900;
const PARTICLES = 28;

function Silhouette({ src, className }: { src: string; className: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- already the right size
  return <img src={src} alt="" className={cn("absolute inset-0 size-full object-contain", css.white, className)} />;
}

function Sequence({ growth, look, onDone }: { growth: Evolution; look: Look; onDone: () => void }) {
  const still = useReducedMotion();
  const [phase, setPhase] = useState<Phase>(still ? "reveal" : "charge");
  const { from, to } = growth;

  useEffect(() => {
    if (phase === "reveal") {
      play("level-up");
      void celebrate("big");
      return;
    }
    const next = setTimeout(() => setPhase(phase === "charge" ? "flicker" : "reveal"), phase === "charge" ? CHARGE_MS : FLICKER_MS);
    return () => clearTimeout(next);
  }, [phase]);

  // Have the new picture ready before it is needed.
  useEffect(() => { new Image().src = to.image; }, [to.image]);

  const revealed = phase === "reveal";
  return (
    <motion.div
      role="dialog" aria-modal aria-label={`Level ${to.level}: ${to.name}`}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      onClick={() => !revealed && setPhase("reveal")}
      className="fixed inset-0 z-210 flex flex-col items-center justify-center overflow-hidden bg-[#070504] px-6 text-center text-white"
      style={{ "--charge": `${CHARGE_MS}ms`, "--flicker": `${FLICKER_MS}ms` } as CSSProperties}
    >
      <div aria-hidden className="absolute inset-0 bg-[radial-gradient(50%_40%_at_50%_42%,rgba(255,138,31,0.22),transparent)]" />
      <div className="relative aspect-square w-[min(74vw,46dvh)]">
        {revealed ? (
          <>
            <div aria-hidden className={cn("absolute -inset-3/5 rounded-full", css.rays)} />
            {[0, 0.12, 0.26].map((d) => <div key={d} aria-hidden className={cn("absolute inset-0 rounded-full", css.wave)} style={{ "--d": `${d}s` } as CSSProperties} />)}
            <motion.div initial={still ? false : { scale: 0.72 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 210, damping: 13 }}>
              <PetFigure stage={to} look={look} />
            </motion.div>
          </>
        ) : (
          <>
            {Array.from({ length: PARTICLES }, (_, i) => (
              <i key={i} aria-hidden className={css.particle} style={{ "--r": `${(i * 137.5) % 360}deg`, "--d": `${(i % 9) * 0.1}s` } as CSSProperties} />
            ))}
            {phase === "charge" ? (
              <div className={cn("absolute inset-0", css.shake)}>
                <PetFigure stage={from} look={look} still />
                <Silhouette src={from.image} className={css.fade} />
              </div>
            ) : (
              <>
                <Silhouette src={from.image} className={css.old} />
                <Silhouette src={to.image} className={css.new} />
              </>
            )}
          </>
        )}
      </div>
      {revealed && !still && <div aria-hidden className={cn("pointer-events-none absolute inset-0 bg-[#fff6e8]", css.flash)} />}

      <div className="relative mt-6 flex h-60 flex-col items-center" aria-live="polite">
        {revealed ? (
          <>
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.35 }} className="text-sm font-medium text-gold-light">Level {to.level}</motion.p>
            <h2 aria-label={to.name} className="mt-1 flex font-anton text-[clamp(3.5rem,17vw,6.5rem)] leading-none uppercase">
              {[...to.name].map((letter, i) => (
                <motion.span key={i} aria-hidden initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 + i * 0.05, type: "spring", stiffness: 380, damping: 20 }}>{letter}</motion.span>
              ))}
            </h2>
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.85 }} className="mt-3 max-w-xs text-neutral-300 text-balance">{to.line}</motion.p>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.1 }} className="mt-6"><Button onClick={onDone} autoFocus>See what you earned</Button></motion.div>
          </>
        ) : (
          <p className="text-neutral-400">{phase === "charge" ? "Something is happening…" : " "}</p>
        )}
      </div>
    </motion.div>
  );
}

export function EvolutionScreen({ growth, look, onDone }: { growth: Evolution | null; look: Look; onDone: () => void }) {
  return <AnimatePresence>{growth && <Sequence key={growth.to.level} growth={growth} look={look} onDone={onDone} />}</AnimatePresence>;
}
