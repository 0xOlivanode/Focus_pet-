"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CloudOff } from "lucide-react";
import { BadgeCelebration } from "@/components/badges/BadgeCelebration";
import { Page } from "@/components/layout/Page";
import { Button } from "@/components/ui/Button";
import { StatusCard } from "@/components/ui/StatusCard";
import { useBadges } from "@/hooks/useBadges";
import { usePet, type PetState } from "@/hooks/usePet";
import { useWardrobe } from "@/hooks/useShop";
import { useStored } from "@/hooks/useStored";
import { hasOwnName, isFromBeforeRelaunch, type Pet } from "@/lib/game/pet";
import { writeJson } from "@/lib/storage";
import { useFocusTimer } from "@/providers/focus-timer";
import { useGame } from "@/providers/game";
import { usePlayer } from "@/providers/session";
import { FocusPanel } from "./FocusPanel";
import { HatchScreen } from "./HatchScreen";
import { HomeSkeleton } from "./HomeSkeleton";
import { InviteCard } from "./InviteCard";
import { HOME_GRID } from "./layout";
import { LevelsSheet } from "./LevelsSheet";
import { NameSheet } from "./NameSheet";
import { Notices } from "./Notices";
import { PetCard } from "./PetCard";
import { WhatsNew } from "./WhatsNew";

const ASKED_FOR_NAME = "focuspet.asked-for-name";
const SEEN_WHATS_NEW = "focuspet.whats-new-seen";

function PetHome({ pet, repairableStreak, past }: PetState & { pet: Pet }) {
  const { address } = usePlayer();
  const router = useRouter();
  const { rewardOpen } = useGame();
  const { timer } = useFocusTimer();
  const { data: wardrobe } = useWardrobe(address);
  const { fresh, seen } = useBadges(address);
  const [sheet, setSheet] = useState<"names" | "levels" | null>(null);
  const look = wardrobe?.look ?? {};
  const free = timer.status === "idle" && !rewardOpen && sheet === null;
  const newsUnseen = useStored(SEEN_WHATS_NEW) === null && isFromBeforeRelaunch(pet) && !past;
  // Asked once, right after hatching.
  const askForName = useStored(ASKED_FOR_NAME) === null && !hasOwnName(pet) && !past && !newsUnseen;
  const closeNames = () => {
    writeJson(ASKED_FOR_NAME, true);
    setSheet(null);
  };

  return (
    <main className={HOME_GRID}>
      <h1 className="sr-only">Home</h1>
      <Notices pet={pet} repairableStreak={repairableStreak} />
      <PetCard pet={pet} look={look} onEdit={() => setSheet("names")} onCloset={() => router.push("/app/shop?view=closet")} onLevels={() => setSheet("levels")} />
      <FocusPanel pet={pet} look={look} />
      <InviteCard className="lg:col-span-2" />

      <NameSheet pet={pet} open={sheet === "names" || askForName} onClose={closeNames} />
      <LevelsSheet xp={pet.xp} open={sheet === "levels"} onClose={() => setSheet(null)} />
      {/* One at a time, and never over a running session or a reward. */}
      <WhatsNew pet={pet} open={free && newsUnseen} onClose={() => writeJson(SEEN_WHATS_NEW, true)} />
      <BadgeCelebration fresh={fresh} open={free && !newsUnseen && !askForName && !past && fresh.length > 0} onClose={seen} />
    </main>
  );
}

export function Home() {
  const { address } = usePlayer();
  const { data, isError, refetch, isFetching } = usePet(address);
  if (data?.pet) return <PetHome {...data} pet={data.pet} />;
  if (data) return <HatchScreen />;
  if (!isError) return <HomeSkeleton />;
  return (
    <Page>
      <StatusCard tone="error" icon={<CloudOff size={22} />} title="Couldn't load your pet" action={<Button loading={isFetching} onClick={() => void refetch()}>Try again</Button>}>
        The network didn&apos;t answer. Your pet is safe.
      </StatusCard>
    </Page>
  );
}
