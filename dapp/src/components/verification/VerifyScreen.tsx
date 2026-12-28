"use client";

import { useEffect, useState } from "react";
import { LogOut, ScanFace } from "lucide-react";
import { LegalFooter } from "@/components/layout/LegalFooter";
import { Button, buttonClass } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import { useFaceCheck } from "@/hooks/useFaceCheck";
import { useVerification } from "@/hooks/useVerification";
import { toPlayerError } from "@/lib/errors";
import { notify } from "@/lib/notify";
import { faceCheckResult } from "@/lib/verification/face-check";
import type { Identity } from "@/lib/verification/identity";
import { isMagicKind, type WalletKind } from "@/lib/wallets/types";
import { useSession } from "@/providers/session";

const CHECK_EVERY_MS = 4_000;
/** GoodDollar usually needs a few seconds to write its answer down. */
const GIVE_UP_AFTER_MS = 5 * 60_000;
const GOOD_DOLLAR_URL = "https://gooddapp.org";

interface Words { title: string; body: string; action: "verify" | "renew-elsewhere" | null }

function wordsFor(identity: Identity | undefined, failed: boolean): Words {
  if (identity?.state === "blocked") {
    return { title: "This account can't play", body: "GoodDollar has blocked this account, so FocusPet can't let it in. GoodDollar's support team can tell you why.", action: null };
  }
  if (identity?.state === "ended" && identity.linked) {
    return { title: "Time to verify again", body: "This account was verified through another wallet of yours. Verify again there, in GoodDapp, and you can play here too.", action: "renew-elsewhere" };
  }
  if (failed) return { title: "That didn't go through", body: "The face check wasn't finished. Find good light, take off glasses or a hat, and try once more.", action: "verify" };
  if (identity?.state === "ended") {
    return { title: "Time to verify again", body: "GoodDollar's face check only lasts a while, and yours has run out. Your pet and your items are safe.", action: "verify" };
  }
  return { title: "First, a quick face check", body: "FocusPet is for real people, one each. GoodDollar checks that with your camera. It's free and takes about a minute.", action: "verify" };
}

/** GoodDollar allows one wallet per face. On a second one it says it found "your twin". */
function OtherWallet({ kind }: { kind: WalletKind }) {
  return (
    <p className="mt-6 rounded-2xl border border-line bg-surface p-4 text-left text-sm leading-relaxed text-neutral-400">
      <span className="text-white">Verified with GoodDollar before?</span>{" "}
      It allows one wallet per person, and says it found your twin if you try another. Play with the wallet you verified:{" "}
      {kind === "valora" ? "open FocusPet in your browser and sign in with it." : kind === "magic" ? "sign out, then choose “Continue with GoodDrops” or “Continue with BlockSlide” if you verified there, or “Use a wallet instead”." : "sign out, then sign in with the account or wallet you verified."}
    </p>
  );
}

function Waiting() {
  return (
    <>
      <h1 className="text-3xl font-medium tracking-tight text-balance">Almost there</h1>
      <p role="status" className="mt-3 flex items-center gap-2.5 text-neutral-400"><Spinner className="size-4 text-gold" /> GoodDollar is confirming your check…</p>
    </>
  );
}

export function VerifyScreen() {
  const { signOut, player } = useSession();
  // Where the player came back from, read once: the address is tidied up below.
  const [result] = useState(() => faceCheckResult(window.location.search));
  const [waiting, setWaiting] = useState(result === true);
  const { identity, checkAgain, checking } = useVerification({ every: waiting ? CHECK_EVERY_MS : undefined });
  const { start, leaving } = useFaceCheck();

  useEffect(() => {
    if (result !== null) window.history.replaceState(null, "", window.location.pathname);
  }, [result]);
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setWaiting(false), GIVE_UP_AFTER_MS);
    return () => clearTimeout(timer);
  }, [waiting]);

  const checkNow = async () => {
    const answer = await checkAgain();
    if (answer && answer.state !== "verified") notify.info("Not verified yet", { body: "If you just finished, give it a minute and check again.", id: "verification" });
  };
  const leave = () => signOut().catch((error) => notify.problem(toPlayerError(error), "Couldn't sign you out"));
  const words = wordsFor(identity, result === false);

  return (
    <div className="flex min-h-[calc(100dvh-var(--header))] flex-col">
      <main className="mx-auto flex w-full max-w-sm flex-1 flex-col items-center justify-center px-5 pt-8 text-center">
        <div className="relative mb-7">
          <span aria-hidden className="absolute -inset-6 rounded-full bg-orange-500/20 blur-3xl" />
          <span className="relative flex size-24 items-center justify-center rounded-[2rem] border border-gold/40 bg-linear-to-br from-[#3a2415] to-raised text-gold-light"><ScanFace size={42} strokeWidth={1.4} /></span>
        </div>
        {waiting ? <Waiting /> : (
          <>
            <h1 className="text-3xl font-medium tracking-tight text-balance">{words.title}</h1>
            <p className="mt-3 leading-relaxed text-neutral-400 text-pretty">{words.body}</p>
            {words.action === "verify" && <Button className="mt-8 w-full" loading={leaving} onClick={() => void start()}>{!leaving ? "Verify with GoodDollar" : player && isMagicKind(player.kind) ? "Opening GoodDollar" : "Sign in your wallet"}</Button>}
            {words.action === "renew-elsewhere" && <a href={GOOD_DOLLAR_URL} target="_blank" rel="noreferrer" className={buttonClass("primary", "md", "mt-8 w-full")}>Open GoodDapp</a>}
            {words.action === "verify" && identity?.state === "never" && player && <OtherWallet kind={player.kind} />}
            {words.action && <p className="mt-4 text-xs leading-relaxed text-neutral-500 text-balance">The check happens on GoodDollar&apos;s site. FocusPet never sees your face.</p>}
          </>
        )}
        <div className="mt-5 flex flex-wrap justify-center gap-1">
          {!waiting && words.action && <Button variant="ghost" size="sm" loading={checking} onClick={() => void checkNow()}>I&apos;ve done this</Button>}
          <Button variant="ghost" size="sm" icon={<LogOut size={15} />} onClick={() => void leave()}>Sign out</Button>
        </div>
      </main>
      <LegalFooter />
    </div>
  );
}
