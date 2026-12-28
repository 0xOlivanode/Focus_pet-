"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import { itemById } from "@/config/items";
import { cn } from "@/lib/cn";
import type { Stage } from "@/lib/game/submit";
import { isMagicKind, type WalletKind } from "@/lib/wallets/types";
import type { Task } from "@/providers/tasks";

function titleOf({ name, itemId }: Task): string {
  switch (name) {
    case "session": return "Saving your session";
    case "hatch": return "Waking your pet";
    case "names": return "Saving your names";
    case "outfit": return "Changing outfits";
    case "claim": return `Unlocking ${itemById(itemId)?.name ?? "your item"}`;
    case "daily": return "Claiming your G$";
    case "allow": return "Allowing the payment";
    case "purchase": return `Getting your ${itemById(itemId)?.name ?? "item"}`;
    case "sign-out-devices": return "Signing out your devices";
  }
}

const WALLET_NAMES: Record<WalletKind, string> = { minipay: "MiniPay", valora: "Valora", magic: "your wallet", gooddrops: "your wallet", blockslide: "your wallet", browser: "your wallet", phone: "your wallet app" };

const inWallet = (stage: Stage) => stage === "confirming";

function hintFor(stage: Stage, wallet: WalletKind): string {
  if (stage === "preparing") return "Getting things ready…";
  if (stage === "saving") return "Almost there…";
  return `Confirm in ${WALLET_NAMES[wallet]} to continue.`;
}

const STEPS: readonly { label: string; stages: readonly Stage[] }[] = [
  { label: "Ready", stages: ["preparing"] },
  { label: "Confirm", stages: ["confirming"] },
  { label: "Save", stages: ["saving"] },
];

function Steps({ stage }: { stage: Stage }) {
  const current = STEPS.findIndex((step) => step.stages.includes(stage));
  return (
    <ol className="flex items-center gap-2" aria-hidden>
      {STEPS.map((step, i) => (
        <li key={step.label} className="flex items-center gap-2 text-xs">
          <span className={cn("flex size-5 items-center justify-center rounded-full border transition-colors duration-300", i < current ? "border-gold bg-gold text-black" : i === current ? "border-white text-white" : "border-neutral-700 text-transparent")}>
            {i < current ? <Check size={11} strokeWidth={4} /> : <span className="size-1.5 rounded-full bg-current" />}
          </span>
          <span className={cn("transition-colors duration-300", i === current ? "text-white" : "text-neutral-500")}>{step.label}</span>
          {i < STEPS.length - 1 && <span className="h-px w-5 bg-neutral-700" />}
        </li>
      ))}
    </ol>
  );
}

/** An egg that glows and rocks a little, in rings that breathe. */
function GlowingEgg() {
  return (
    <div className="relative flex size-40 items-center justify-center">
      {[0, 1].map((i) => (
        <motion.span key={i} aria-hidden animate={{ scale: [0.75, 1.25], opacity: [0.35, 0] }} transition={{ duration: 2.4, repeat: Infinity, ease: "easeOut", delay: i * 1.2 }} className="absolute inset-0 rounded-full border border-gold" />
      ))}
      <span aria-hidden className="absolute size-24 rounded-full bg-gold/25 blur-2xl" />
      <motion.img src="/pets/1.webp" alt="" width={96} height={96} animate={{ rotate: [0, -5, 5, -3, 0], y: [0, -4, 0] }} transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }} className="relative size-24 object-contain" />
    </div>
  );
}

interface TaskOverlayProps {
  task: Task | null;
  wallet: WalletKind | null;
  onCancel: () => void;
}

export function TaskOverlay({ task, wallet, onCancel }: TaskOverlayProps) {
  const waiting = task !== null && inWallet(task.stage);
  const full = task !== null && wallet !== null && (!task.quiet || waiting);
  return (
    <>
      <AnimatePresence>
        {full && (
          <motion.div key="full" data-above-sheets role="dialog" aria-modal aria-labelledby="task-title" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} className="pointer-events-auto fixed inset-0 z-200 flex flex-col items-center justify-center gap-7 bg-black/95 p-6 text-center backdrop-blur-sm">
            <GlowingEgg />
            <div aria-live="polite">
              <h2 id="task-title" className="text-2xl font-medium text-white">{titleOf(task)}</h2>
              <p className="mx-auto mt-2 min-h-10 max-w-xs text-sm leading-relaxed text-neutral-400 text-balance">{hintFor(task.stage, wallet)}</p>
            </div>
            {!(wallet && isMagicKind(wallet)) && <Steps stage={task.stage} />}
            <div className={cn("flex min-h-12 gap-3 transition-opacity duration-200", !waiting && "pointer-events-none opacity-0")} inert={!waiting}>
              <Button variant="secondary" onClick={onCancel}>Cancel</Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {task && !full && (
          <motion.div key="pill" role="status" initial={{ y: 40, opacity: 0, x: "-50%" }} animate={{ y: 0, opacity: 1, x: "-50%" }} exit={{ y: 40, opacity: 0, x: "-50%" }} transition={{ type: "spring", stiffness: 420, damping: 34 }} className="fixed bottom-[max(1.5rem,env(safe-area-inset-bottom))] left-1/2 z-200 flex items-center gap-3 whitespace-nowrap rounded-full border border-line bg-surface/95 py-3 pr-5 pl-4 text-sm font-medium text-white shadow-2xl backdrop-blur-md">
            <Spinner className="size-4 text-gold opacity-100" />
            {titleOf(task)}…
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
