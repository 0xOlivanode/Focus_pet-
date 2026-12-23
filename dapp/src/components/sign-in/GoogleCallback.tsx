"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { UserRoundX } from "lucide-react";
import { buttonClass } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import { StatusCard } from "@/components/ui/StatusCard";
import { PlayerError, toPlayerError } from "@/lib/errors";
import { finishGoogleSignIn } from "@/lib/wallets/magic";
import { useSession } from "@/providers/session";

const SLOW_MS = 25_000;

/** Where Google sends people back to. Finishes signing in and opens the app. */
export function GoogleCallback() {
  const { signIn } = useSession();
  const router = useRouter();
  const [problem, setProblem] = useState<string>();
  const [slow, setSlow] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return; // the code from Google works once
    started.current = true;
    const { search } = window.location;
    const cancelled = new URLSearchParams(search).has("error");
    (cancelled ? Promise.reject(new PlayerError("cancelled", "Google sign-in was cancelled.")) : finishGoogleSignIn(search))
      .then(() => signIn("magic"))
      .then(() => router.replace("/app"))
      .catch((error) => setProblem(toPlayerError(error).message));
  }, [router, signIn]);

  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5">
      {problem ? (
        <StatusCard tone="error" icon={<UserRoundX size={22} />} title="Couldn't sign you in" action={<Link href="/app" className={buttonClass()}>Try again</Link>}>{problem}</StatusCard>
      ) : (
        <div role="status" className="flex flex-col items-center gap-5 text-center">
          <Spinner className="size-7 text-gold" />
          <p className="text-lg font-medium">Signing you in…</p>
          {slow && <p className="text-sm text-neutral-400">This is taking longer than usual. <Link href="/app" className="text-white underline underline-offset-4">Start again</Link></p>}
        </div>
      )}
    </main>
  );
}
