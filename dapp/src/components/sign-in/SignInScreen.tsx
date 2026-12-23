"use client";

import { useEffect, useState, type FormEvent } from "react";
import { PetFigure } from "@/components/pet/PetFigure";
import { AnimatePresence, motion } from "framer-motion";
import { LegalFooter } from "@/components/layout/LegalFooter";
import { Button, buttonClass } from "@/components/ui/Button";
import { GASLESS, MAGIC_KEY, WALLETCONNECT_PROJECT_ID } from "@/config/env";
import { toPlayerError } from "@/lib/errors";
import { STAGES } from "@/lib/game/stages";
import { notify } from "@/lib/notify";
import { startGoogleSignIn, warmUpMagic } from "@/lib/wallets/magic";
import { isValoraBrowser } from "@/lib/wallets/valora";
import { EmailCode } from "./EmailCode";
import { GoogleIcon } from "./GoogleIcon";
import { ValoraConnect } from "./ValoraConnect";

type Step = { name: "choose" } | { name: "email"; email: string } | { name: "valora" };

const looksLikeEmail = (value: string) => /^\S+@\S+\.\S{2,}$/.test(value);

const Divider = () => (
  <div className="flex items-center gap-3 text-xs text-neutral-500"><span className="h-px flex-1 bg-neutral-800" />or<span className="h-px flex-1 bg-neutral-800" /></div>
);

function EmailForm({ onEmail }: { onEmail: (email: string) => void }) {
  const [email, setEmail] = useState("");
  const [problem, setProblem] = useState<string>();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const address = email.trim().toLowerCase();
    if (looksLikeEmail(address)) onEmail(address);
    else setProblem("That email doesn't look right.");
  };

  return (
    <form onSubmit={submit} noValidate>
      <div className="flex items-center gap-1 rounded-full border border-line bg-surface p-1 transition-colors focus-within:border-neutral-500">
        <input
          type="email"
          value={email}
          onChange={(e) => { setEmail(e.target.value); setProblem(undefined); }}
          placeholder="you@email.com"
          aria-label="Your email"
          aria-invalid={!!problem}
          autoComplete="email"
          inputMode="email"
          className="min-w-0 flex-1 bg-transparent px-4 text-base outline-none placeholder:text-neutral-600"
        />
        <Button type="submit" size="sm" disabled={!email}>Continue</Button>
      </div>
      {problem && <p role="alert" className="mt-2 text-sm text-red-300">{problem}</p>}
    </form>
  );
}

function GoogleButton() {
  const [leaving, setLeaving] = useState(false);
  const google = async () => {
    setLeaving(true);
    try {
      await startGoogleSignIn();
    } catch (error) {
      setLeaving(false);
      notify.problem(toPlayerError(error), "Couldn't open Google");
    }
  };
  return <Button className="w-full" loading={leaving} icon={<GoogleIcon />} onClick={google}>Continue with Google</Button>;
}

function MagicChoices({ onEmail }: { onEmail: (email: string) => void }) {
  useEffect(warmUpMagic, []);
  return (
    <div className="flex flex-col gap-4">
      <GoogleButton />
      <Divider />
      <EmailForm onEmail={onEmail} />
    </div>
  );
}

/**
 * Inside Valora, players use their Valora wallet. Email shows up only when that
 * didn't work out, so nobody makes a second account by accident or gets stuck.
 * Google is never offered: it refuses to sign in inside an app's browser.
 */
function ValoraChoices({ onEmail, onValora, offerEmail }: { onEmail: (email: string) => void; onValora: () => void; offerEmail: boolean }) {
  return (
    <div className="flex flex-col gap-4">
      <Button className="w-full" onClick={onValora}>
        <span aria-hidden className="size-4 rounded-full bg-[#FBCC5C] ring-2 ring-[#35D07F]" /> Continue with Valora
      </Button>
      {offerEmail && <><Divider /><EmailForm onEmail={onEmail} /></>}
    </div>
  );
}

/** Web sign-in opens once players' fees are covered. Until then, FocusPet lives in MiniPay. */
function OnlyInMiniPay() {
  return (
    <div className="flex flex-col items-center gap-5">
      <p className="text-sm leading-relaxed text-neutral-400 text-balance">FocusPet lives in MiniPay for now. Open MiniPay, go to the Mini Apps page and search for FocusPet.</p>
      <a href="https://www.minipay.to" target="_blank" rel="noreferrer" className={buttonClass("primary")}>Get MiniPay</a>
    </div>
  );
}

export function SignInScreen() {
  const [step, setStep] = useState<Step>({ name: "choose" });
  const [leftValora, setLeftValora] = useState(false);
  const back = () => setStep({ name: "choose" });
  const toEmail = (email: string) => setStep({ name: "email", email });
  const viaValora = isValoraBrowser() && !!WALLETCONNECT_PROJECT_ID;

  const choices = () => {
    if (!GASLESS) return <OnlyInMiniPay />;
    if (viaValora) return <ValoraChoices onEmail={toEmail} onValora={() => setStep({ name: "valora" })} offerEmail={leftValora && !!MAGIC_KEY} />;
    return MAGIC_KEY ? <MagicChoices onEmail={toEmail} /> : <OnlyInMiniPay />;
  };

  return (
    <div className="flex min-h-[calc(100dvh-var(--header))] flex-col">
      <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-5 pt-8">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={step.name} initial={{ opacity: 0, x: step.name === "choose" ? -16 : 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
            {step.name === "email" && <EmailCode email={step.email} onBack={back} />}
            {step.name === "valora" && <ValoraConnect onBack={() => { setLeftValora(true); back(); }} />}
            {step.name === "choose" && (
              <div className="text-center">
                <div className="relative mx-auto mb-5 w-52">
                  <span aria-hidden className="absolute inset-4 rounded-full bg-orange-500/30 blur-3xl" />
                  <PetFigure stage={STAGES[1]} />
                </div>
                <h1 className="text-4xl font-medium tracking-tight text-balance">Focus, and watch it grow</h1>
                <p className="mt-3 mb-8 text-neutral-400 text-balance">Your pet grows every time you focus. Sign in to meet it.</p>
                {choices()}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </main>
      <LegalFooter />
    </div>
  );
}
