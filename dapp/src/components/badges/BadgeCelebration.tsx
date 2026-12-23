"use client";

import { useEffect } from "react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { celebrate } from "@/lib/celebrate";
import type { BadgeState } from "@/lib/game/badges";
import { play } from "@/lib/sound";
import { BadgeArt } from "./BadgeArt";

const SHOWN = 6;

/** Badges the player hasn't seen yet, all in one go. */
export function BadgeCelebration({ fresh, open, onClose }: { fresh: BadgeState[]; open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return;
    play("badge");
    void celebrate();
  }, [open]);
  const [first] = fresh;
  if (!first) return null;
  const single = fresh.length === 1;
  return (
    <Sheet open={open} onClose={onClose} title={single ? "New badge" : `${fresh.length} new badges`} hideTitle>
      <div className="text-center">
        <div className={single ? "mx-auto w-44" : "mx-auto grid max-w-xs grid-cols-3 gap-3"}>
          {fresh.slice(0, SHOWN).map(({ badge }, i) => (
            <motion.div key={badge.id} initial={{ rotateY: 180, scale: 0.4, opacity: 0 }} animate={{ rotateY: 0, scale: 1, opacity: 1 }} transition={{ delay: 0.1 + i * 0.12, type: "spring", stiffness: 170, damping: 15 }}>
              <BadgeArt badge={badge} />
              {!single && <p className="mt-1.5 text-xs font-medium text-neutral-300">{badge.name}</p>}
            </motion.div>
          ))}
        </div>
        <h2 className="mt-5 text-2xl font-semibold">{single ? first.badge.name : `${fresh.length} new badges`}</h2>
        <p className="mt-1.5 text-sm text-neutral-400">{single ? `${first.badge.how}. Done.` : "They're all on your Activity page."}</p>
        <Button className="mt-6 w-full" onClick={onClose}>Keep going</Button>
      </div>
    </Sheet>
  );
}
