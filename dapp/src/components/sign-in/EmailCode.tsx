"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Mail } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import { cn } from "@/lib/cn";
import { toPlayerError } from "@/lib/errors";
import { startEmailSignIn, type EmailSignIn, type EmailStep } from "@/lib/wallets/magic";
import type { MagicKind } from "@/lib/wallets/types";
import { useSession } from "@/providers/session";

const LENGTH = 6;
const RESEND_AFTER_SECONDS = 30;

type State = "sending" | "asking" | "checking" | "check-email" | "stuck";

const STEP: Record<EmailStep, { state: State; message?: string }> = {
  "code-sent": { state: "asking" },
  "wrong-code": { state: "asking", message: "That code isn't right. Check it and try again." },
  "code-expired": { state: "stuck", message: "That code has expired. Get a new one." },
  "too-many-tries": { state: "stuck", message: "Too many tries. Get a new code to continue." },
  wait: { state: "stuck", message: "You've asked for a lot of codes. Wait a minute, then try again." },
  "check-email": { state: "check-email" },
  "link-expired": { state: "stuck", message: "That link has expired. Get a new code to continue." },
};

export function EmailCode({ kind, email, onBack }: { kind: MagicKind; email: string; onBack: () => void }) {
  const { signIn } = useSession();
  const [state, setState] = useState<State>("sending");
  const [message, setMessage] = useState<string>();
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [wait, setWait] = useState(RESEND_AFTER_SECONDS);
  const [round, setRound] = useState(0);
  const current = useRef<EmailSignIn | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let over = false;
    const show = (next: State, text?: string) => {
      if (over) return;
      setState(next);
      setMessage(text);
      setCode("");
    };
    (async () => {
      try {
        const attempt = await startEmailSignIn(kind, email, (step) => {
          if (step === "code-sent" && !over) setSent(true);
          show(STEP[step].state, STEP[step].message);
        });
        if (over) return attempt.cancel();
        current.current = attempt;
        await attempt.done;
        if (!over) await signIn(kind);
      } catch (error) {
        if (!over) show("stuck", toPlayerError(error).message);
      }
    })();
    return () => {
      over = true;
      current.current?.cancel();
      current.current = null;
    };
  }, [email, kind, round, signIn]);

  useEffect(() => {
    if (state === "asking") input.current?.focus();
  }, [state]);

  useEffect(() => {
    if (wait === 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1_000);
    return () => clearTimeout(timer);
  }, [wait]);

  const type = useCallback((value: string) => {
    const digits = value.replace(/\D/g, "").slice(0, LENGTH);
    setCode(digits);
    setMessage(undefined);
    if (digits.length === LENGTH) {
      setState("checking");
      current.current?.submitCode(digits);
    }
  }, []);

  const resend = () => {
    setSent(false);
    setState("sending");
    setMessage(undefined);
    setCode("");
    setWait(RESEND_AFTER_SECONDS);
    setRound((r) => r + 1);
  };

  return (
    <div className="flex flex-col items-center text-center">
      <div className="mb-5 flex size-14 items-center justify-center rounded-2xl border border-line bg-raised text-gold"><Mail size={22} /></div>
      <h1 className="text-2xl font-medium">{state === "stuck" && !sent ? "No code sent" : "Check your email"}</h1>
      <p className="mt-2 text-sm leading-relaxed text-neutral-400">
        {state === "sending" ? "Sending a code to" : state === "check-email" ? "New device? Tap the link we just sent to" : sent ? "We sent a 6-digit code to" : "We couldn't send a code to"}<br />
        <span className="break-all font-medium text-white">{email}</span>
      </p>

      {state !== "check-email" && (
        <label className="relative mt-7 block w-full max-w-xs">
          <span className="sr-only">6-digit code</span>
          {/* One real field under six boxes, so pasting and autofill just work. */}
          <input
            ref={input}
            value={code}
            onChange={(e) => type(e.target.value)}
            disabled={state !== "asking"}
            inputMode="numeric"
            autoComplete="one-time-code"
            aria-invalid={!!message}
            aria-describedby="code-message"
            className="peer absolute inset-0 z-10 size-full cursor-text text-base opacity-0 disabled:cursor-default"
          />
          <span aria-hidden className="grid grid-cols-6 gap-2">
            {Array.from({ length: LENGTH }, (_, i) => (
              <span key={i} className={cn(
                "flex aspect-[4/5] items-center justify-center rounded-xl border bg-raised text-xl font-semibold tabular-nums transition-colors duration-150",
                message ? "border-red-500/60" : i === code.length && state === "asking" ? "border-gold" : code[i] ? "border-neutral-500" : "border-line",
                state !== "asking" && "opacity-50",
              )}>{code[i]}</span>
            ))}
          </span>
        </label>
      )}

      <p id="code-message" role="status" className={cn("mt-4 flex min-h-6 items-center gap-2 text-sm", message ? "text-red-300" : "text-neutral-400")}>
        {message ?? (state === "checking" ? <><Spinner className="size-4" /> Signing you in…</> : state === "sending" ? <><Spinner className="size-4" /> Sending…</> : state === "check-email" ? <><Spinner className="size-4" /> Waiting for you to approve it…</> : null)}
      </p>

      <Button variant={state === "stuck" ? "primary" : "ghost"} size="sm" className="mt-3" disabled={state === "sending" || state === "checking" || (wait > 0 && state !== "stuck")} onClick={resend}>
        {wait > 0 && state !== "stuck" ? `New code in ${wait}s` : "Send a new code"}
      </Button>
      <Button variant="ghost" size="sm" icon={<ArrowLeft size={15} />} onClick={onBack}>Use another way</Button>
    </div>
  );
}
