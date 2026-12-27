"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { ItemSheet } from "@/components/shop/ItemSheet";
import { CARE, REVIVE, STREAK_REPAIR, type ShopItem } from "@/config/items";
import { useDailyClaim } from "@/hooks/useDailyClaim";
import { useFaceCheck } from "@/hooks/useFaceCheck";
import { useNow } from "@/hooks/useNow";
import { useVerification } from "@/hooks/useVerification";
import { formatDuration, formatMoney, plural } from "@/lib/format";
import { hasOldFunction } from "@/lib/game/actions";
import { oldFunctionsOnly } from "@/lib/wallets/types";
import { healthNow, LOW_HEALTH, petLabel, type Pet } from "@/lib/game/pet";
import { useGame } from "@/providers/game";
import { usePlayer } from "@/providers/session";
import { useTasks } from "@/providers/tasks";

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

const RENEW_WITHIN_SECONDS = 3 * 24 * 60 * 60;

/** Without this, a face check that runs out would stop someone in the middle of a streak. */
function RenewNotice({ until }: { until: number }) {
  const { start, leaving } = useFaceCheck();
  const day = new Date(until * 1000).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  return (
    <Notice image={null} title="Verify again soon" action={<Button size="sm" loading={leaving} onClick={() => void start()}>Verify</Button>}>
      Your GoodDollar face check runs out on {day}. Renew it now and keep your streak going.
    </Notice>
  );
}

/** The things that need the player, most pressing first. */
export function Notices({ pet, repairableStreak }: { pet: Pet; repairableStreak: number }) {
  const now = useNow();
  const { unsaved, saveUnsaved, claimDaily } = useGame();
  const { data: daily } = useDailyClaim();
  const { task } = useTasks();
  const { kind } = usePlayer();
  const { identity } = useVerification();
  const endsSoon = identity?.until && !identity.linked && identity.until - now < RENEW_WITHIN_SECONDS ? identity.until : null;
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
    // There is no older function for this one, so MiniPay would refuse it.
    repairableStreak > 0 && (!oldFunctionsOnly(kind) || hasOldFunction(STREAK_REPAIR)) && (
      <Notice key="repair" image={STREAK_REPAIR.image} title={`Your ${plural(repairableStreak, "day").replace(/ days?$/, "-day")} streak can be saved`} action={<Button size="sm" onClick={() => setBuying(STREAK_REPAIR)}>Repair</Button>}>
        You have three days from the session after you missed.
      </Notice>
    ),
    health > 0 && health <= LOW_HEALTH && (
      <Notice key="hungry" image={GOLDEN_APPLE.image} title={`${petLabel(pet)} is running low`} action={<Button size="sm" onClick={() => setBuying(GOLDEN_APPLE)}>Feed</Button>}>
        {health}% health left. Every session gives back 5%.
      </Notice>
    ),
    endsSoon !== null && <RenewNotice key="renew" until={endsSoon} />,
    !!daily?.ready && (
      <Notice key="daily" image="/badges/chest.webp" title="Your daily G$ is ready" action={<Button size="sm" loading={task?.name === "daily"} onClick={() => void claimDaily()}>Claim</Button>}>
        {formatMoney(daily.ready, "G$")}, free from GoodDollar. Spend it in the shop.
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
