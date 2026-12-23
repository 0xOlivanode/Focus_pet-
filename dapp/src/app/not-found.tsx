import Link from "next/link";
import { PetFigure } from "@/components/pet/PetFigure";
import { buttonClass } from "@/components/ui/Button";
import { EGG } from "@/lib/game/stages";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-5 text-center">
      <PetFigure stage={EGG} className="w-48" />
      <h1 className="mt-6 text-3xl font-medium tracking-tight text-balance">Nothing hatched here</h1>
      <p className="mt-2 text-neutral-400">This page doesn&apos;t exist, or it moved.</p>
      <Link href="/app" className={buttonClass("primary", "md", "mt-7")}>Go to my pet</Link>
    </main>
  );
}
