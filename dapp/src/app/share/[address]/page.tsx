import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { getAddress, isAddress } from "viem";
import { LegalFooter } from "@/components/layout/LegalFooter";
import { PetFigure } from "@/components/pet/PetFigure";
import { PetScene } from "@/components/pet/PetScene";
import { buttonClass } from "@/components/ui/Button";
import { APP_URL } from "@/config/env";
import { inviteLink } from "@/lib/referral";
import { playerCard } from "@/server/player-card";

export const revalidate = 600;
export const generateStaticParams = () => []; // each page is made on its first visit, then kept

interface Props { params: Promise<{ address: string }> }

const load = cache(async (raw: string) => {
  if (!isAddress(raw, { strict: false })) return null;
  const address = getAddress(raw);
  const card = await playerCard(address);
  return card && { address, card };
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const player = await load((await params).address);
  if (!player) return { title: "FocusPet" };
  const { address, card } = player;
  const title = `${card.petName}, level ${card.stage.level} ${card.stage.name}`;
  const description = `${card.owner} has focused for ${card.facts[2].value} this season. Hatch your own and catch up.`;
  const image = { url: `${APP_URL}/api/og?player=${address}`, width: 1200, height: 630, alt: title };
  return {
    title, description,
    openGraph: { title, description, images: [image], type: "website", url: `${APP_URL}/share/${address}` },
    twitter: { card: "summary_large_image", title, description, images: [image.url] },
    other: {
      "fc:frame": "vNext", "fc:frame:image": image.url, "fc:frame:image:aspect_ratio": "1.91:1",
      "fc:frame:button:1": "Hatch your own", "fc:frame:button:1:action": "link", "fc:frame:button:1:target": inviteLink(APP_URL, address),
    },
  };
}

export default async function SharePage({ params }: Props) {
  const player = await load((await params).address);
  if (!player) notFound();
  const { address, card } = player;
  return (
    <>
      <main className="mx-auto w-full max-w-lg px-4 pt-6 sm:pt-12">
        <PetScene className="rounded-[2rem] border border-white/10 px-6 pt-8 pb-7 text-center">
          <PetFigure stage={card.stage} className="mx-auto w-64 sm:w-80" />
          <h1 className="mt-4 text-3xl font-semibold text-balance break-words">{card.petName}</h1>
          <p className="mt-1 text-neutral-400">Raised by {card.owner}</p>
          <p className="mt-4 font-anton text-3xl uppercase">{card.stage.name}</p>
          <p className="text-sm text-gold-light">Level {card.stage.level} of 10</p>
          <dl className="mt-6 grid grid-cols-3 gap-2">
            {card.facts.map(({ label, value }) => <div key={label} className="rounded-2xl bg-black/45 px-2 py-3.5"><dd className="font-semibold tabular-nums">{value}</dd><dt className="text-xs text-neutral-400">{label}</dt></div>)}
          </dl>
        </PetScene>
        <div className="py-8 text-center">
          <p className="mb-5 text-lg text-neutral-300 text-balance">Pets grow when their people focus. Yours is waiting.</p>
          <a href={inviteLink(APP_URL, address)} className={buttonClass("primary", "lg", "w-full sm:w-auto")}>Hatch your own</a>
        </div>
      </main>
      <LegalFooter />
    </>
  );
}
