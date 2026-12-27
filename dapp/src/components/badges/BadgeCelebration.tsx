"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { celebrate } from "@/lib/celebrate";
import { cn } from "@/lib/cn";
import type { Badge, BadgeState } from "@/lib/game/badges";
import { preloadPictures } from "@/lib/pictures";
import { play } from "@/lib/sound";
import { BadgeArt } from "./BadgeArt";

const SHOWN = 6;

const HIDDEN = { rotateY: 180, scale: 0.4, opacity: 0 };
const TURNED = { rotateY: 0, scale: 1, opacity: 1 };

/** A badge that turns over once its picture is here. Until then, its place glows. */
function Medal({ badge, index }: { badge: Badge; index: number }) {
  const [ready, setReady] = useState(false);
  const onReady = useCallback(() => setReady(true), []);
  return (
    <span className="relative block">
      <span aria-hidden className={cn("absolute inset-[6%] rounded-full border border-gold/30 bg-gold/10 transition-opacity duration-300", ready ? "opacity-0" : "animate-pulse")} />
      <motion.span className="block" initial={HIDDEN} animate={ready ? TURNED : HIDDEN} transition={{ delay: 0.1 + index * 0.12, type: "spring", stiffness: 170, damping: 15 }}>
        <BadgeArt badge={badge} onReady={onReady} />
      </motion.span>
    </span>
  );
}

/** Badges the player hasn't seen yet, all in one go. */
export function BadgeCelebration({ fresh, open, onClose }: { fresh: BadgeState[]; open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return;
    play("badge");
    void celebrate();
  }, [open]);
  // Often a welcome message is up first: time to fetch the pictures.
  useEffect(() => preloadPictures(fresh.slice(0, SHOWN).flatMap(({ badge }) => (badge.portrait ? [badge.image, badge.portrait] : [badge.image]))), [fresh]);
  const [first] = fresh;
  if (!first) return null;
  const single = fresh.length === 1;
  return (
    <Sheet open={open} onClose={onClose} title={single ? "New badge" : `${fresh.length} new badges`} hideTitle>
      <div className="text-center">
        <div className={single ? "mx-auto w-44" : "mx-auto grid max-w-xs grid-cols-3 gap-3 max-sm:pt-9"}>
          {fresh.slice(0, SHOWN).map(({ badge }, i) => (
            <div key={badge.id}>
              <Medal badge={badge} index={i} />
              {!single && <p className="mt-1.5 text-xs font-medium text-neutral-300">{badge.name}</p>}
            </div>
          ))}
        </div>
        <h2 className="mt-5 text-2xl font-semibold">{single ? first.badge.name : `${fresh.length} new badges`}</h2>
        <p className="mt-1.5 text-sm text-neutral-400">{single ? `${first.badge.how}. Done.` : "They're all on your Activity page."}</p>
        <Button className="mt-6 w-full" onClick={onClose}>Keep going</Button>
      </div>
    </Sheet>
  );
}
