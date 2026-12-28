"use client";

import { useEffect } from "react";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { warmUpMagic } from "@/lib/wallets/magic";
import { PARTNERS } from "@/lib/wallets/partners";
import type { PartnerKind } from "@/lib/wallets/types";
import { EmailForm } from "./EmailForm";

export function PartnerLogo({ partner, large = false }: { partner: PartnerKind; large?: boolean }) {
  const { logo, onWhite } = PARTNERS[partner];
  return (
    <span aria-hidden className={cn("inline-flex shrink-0", large ? "size-14" : "size-6", onWhite && (large ? "rounded-2xl bg-white p-2.5" : "rounded-lg bg-white p-0.5"))}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a small vector logo */}
      <img src={logo} alt="" className="size-full" />
    </span>
  );
}

/** For people who play a partner's app: the same email opens the same wallet, verified if it was there. */
export function PartnerEmail({ partner, onEmail, onBack }: { partner: PartnerKind; onEmail: (email: string) => void; onBack: () => void }) {
  const { name } = PARTNERS[partner];
  useEffect(() => warmUpMagic(partner), [partner]);
  return (
    <div className="flex flex-col items-center text-center">
      <div className="mb-5 flex"><PartnerLogo partner={partner} large /></div>
      <h1 className="text-2xl font-medium">Use your {name} account</h1>
      <p className="mt-2 mb-7 max-w-xs text-sm leading-relaxed text-neutral-400 text-balance">Enter the email you use on {name}. You get the same wallet here, with your G$ and your verification.</p>
      <div className="w-full text-left"><EmailForm onEmail={onEmail} placeholder={`Your ${name} email`} /></div>
      <Button variant="ghost" size="sm" className="mt-4" icon={<ArrowLeft size={15} />} onClick={onBack}>Use another way</Button>
    </div>
  );
}
