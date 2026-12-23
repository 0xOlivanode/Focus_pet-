"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { ItemSheet } from "@/components/shop/ItemSheet";
import { CARE, REVIVE, STREAK_REPAIR, type ShopItem } from "@/config/items";
import { useNow } from "@/hooks/useNow";
import { formatDuration, plural } from "@/lib/format";
import { healthNow, petLabel, type Pet } from "@/lib/game/pet";
import { useGame } from "@/providers/game";
import { useTasks } from "@/providers/tasks";

const HUNGRY = 30;
const GOLDEN_APPLE = CARE.find((item) => item.id === "SUPER_FOOD")!;

function Notice({ image, title, children, action }: { image: string | null; title: string; children: ReactNode; action: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-3xl border border-gold/35 bg-gold/10 p-4 sm:px-5">
      {/* eslint-disable-next-line @next/next/no-img-element -- already the right size */}
      {image && <img src={image} alt="" className="size-12 shrink-0 object-contain" />}
      <div className="min-w-40 flex-1">
        <p className="font-semibold">{title}</p>
        <p className="mt-0.5 text-sm leading-snug text-neutral-300">{children}</p>
      </div>
      {action}
    </div>
  );
}

/** The things that need the player, most pressing first. */
export function Notices({ pet, repairableStreak }: { pet: Pet; repairableStreak: number }) {
  const now = useNow();
  const { unsaved, saveUnsaved } = useGame();
  const { task } = useTasks();
  const [buying, setBuying] = useState<ShopItem | null>(null);
  const health = healthNow(pet, now);
  const waiting = unsaved.reduce((sum, session) => sum + session.seconds, 0);

  const notices = [
    unsaved.length > 0 && task?.name !== "session" && (
      <Notice key="unsaved" image="/badges/stopwatch.webp" title={unsaved.length === 1 ? "A session is waiting" : `${unsaved.length} sessions are waiting`} action={<Button size="sm" onClick={() => void saveUnsaved()}>Save now</Button>}>
        {formatDuration(waiting)} of focus is safe on this device. Save it to earn the XP.
      </Notice>
    ),
    health === 0 && (
      <Notice key="revive" image={REVIVE.image} title={`${petLabel(pet)} is out cold`} action={<Button size="sm" onClick={() => setBuying(REVIVE)}>Revive</Button>}>
        Nothing is lost. Focus to slowly bring back health, or revive now.
      </Notice>
    ),
    repairableStreak > 0 && (
      <Notice key="repair" image={STREAK_REPAIR.image} title={`Your ${plural(repairableStreak, "day").replace(/ days?$/, "-day")} streak can be saved`} action={<Button size="sm" onClick={() => setBuying(STREAK_REPAIR)}>Repair</Button>}>
        You have three days from the session after you missed.
      </Notice>
    ),
    health > 0 && health <= HUNGRY && (
      <Notice key="hungry" image={GOLDEN_APPLE.image} title={`${petLabel(pet)} is running low`} action={<Button size="sm" onClick={() => setBuying(GOLDEN_APPLE)}>Feed</Button>}>
        {health}% health left. Every session gives back 5%.
      </Notice>
    ),
  ].filter(Boolean);

  return (
    <>
      {notices.length > 0 && <div className="flex flex-col gap-3 lg:col-span-2">{notices}</div>}
      <ItemSheet item={buying} onClose={() => setBuying(null)} />
    </>
  );
}
