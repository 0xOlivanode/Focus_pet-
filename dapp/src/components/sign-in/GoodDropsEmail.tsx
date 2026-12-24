"use client";

import { useEffect } from "react";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { warmUpMagic } from "@/lib/wallets/magic";
import { EmailForm } from "./EmailForm";

/** On white, as GoodDrops shows it: its blue is hard to see on black. */
export const GoodDropsLogo = ({ className = "size-6 rounded-lg p-0.5" }: { className?: string }) => (
  <span aria-hidden className={cn("inline-flex shrink-0 bg-white", className)}>
    {/* eslint-disable-next-line @next/next/no-img-element -- a small vector logo */}
    <img src="/partners/gooddrops.svg" alt="" className="size-full" />
  </span>
);

/** For people who play GoodDrops: the same email opens the same wallet, already verified. */
export function GoodDropsEmail({ onEmail, onBack }: { onEmail: (email: string) => void; onBack: () => void }) {
  useEffect(() => warmUpMagic("gooddrops"), []);
  return (
    <div className="flex flex-col items-center text-center">
      <GoodDropsLogo className="mb-5 size-14 rounded-2xl p-2.5" />
      <h1 className="text-2xl font-medium">Use your GoodDrops account</h1>
      <p className="mt-2 mb-7 max-w-xs text-sm leading-relaxed text-neutral-400 text-balance">Enter the email you use on GoodDrops. You get the same wallet here, with your G$ and your verification.</p>
      <div className="w-full text-left"><EmailForm onEmail={onEmail} placeholder="Your GoodDrops email" /></div>
      <Button variant="ghost" size="sm" className="mt-4" icon={<ArrowLeft size={15} />} onClick={onBack}>Use another way</Button>
    </div>
  );
}
