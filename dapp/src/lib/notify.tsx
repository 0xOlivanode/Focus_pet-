"use client";

// Notifications. One look for all of them: a capsule that drops in and opens up.
import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { AlertTriangle, Check, Info, X } from "lucide-react";
import toast, { type Toast } from "react-hot-toast";
import { cn } from "@/lib/cn";
import type { PlayerError } from "@/lib/errors";
import { play } from "@/lib/sound";
import { ADD_CASH_URL, miniPayProvider } from "@/lib/wallets/minipay";

type Tone = "success" | "error" | "info";

interface NoticeOptions {
  body?: string;
  action?: { label: string; onClick: () => void };
  /** A new notice with the same id replaces the old one. */
  id?: string;
  icon?: ReactNode;
}

const LOOKS: Record<Tone, { icon: ReactNode; color: string; duration: number }> = {
  success: { icon: <Check size={17} strokeWidth={2.75} />, color: "text-gold-light", duration: 4_000 },
  error: { icon: <AlertTriangle size={16} strokeWidth={2.25} />, color: "text-[#f0958a]", duration: 6_500 },
  info: { icon: <Info size={17} strokeWidth={2.25} />, color: "text-neutral-200", duration: 4_500 },
};

/** It lands as a small capsule, then opens to both sides. */
const CAPSULE = "inset(0% calc(50% - 1.75rem) round 1.75rem)";
const OPENED = "inset(0% calc(0% + 0rem) round 1.75rem)";
const SWIPE_AWAY_PX = 24;

/** The icon or a small picture, in a ring that empties as the time runs out. */
function Emblem({ children, duration }: { children: ReactNode; duration: number }) {
  return (
    <span className="relative flex size-11 shrink-0 items-center justify-center">
      <svg aria-hidden viewBox="0 0 44 44" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" className="absolute inset-0 -rotate-90">
        <circle cx="22" cy="22" r="20.5" className="opacity-20" />
        <circle cx="22" cy="22" r="20.5" pathLength={1} strokeDasharray="1 1" className="notice-timer group-hover:[animation-play-state:paused]" style={{ animationDuration: `${duration}ms` }} />
      </svg>
      <span className="flex size-9 items-center justify-center overflow-hidden rounded-full bg-white/5">{children}</span>
    </span>
  );
}

function Notice({ t, tone, title, options }: { t: Toast; tone: Tone; title: string; options: NoticeOptions }) {
  const look = LOOKS[tone];
  const { action, body } = options;
  const close = () => toast.dismiss(t.id);
  return (
    <motion.div
      data-above-sheets
      role={tone === "error" ? "alert" : "status"}
      initial={{ opacity: 0, y: -44, scale: 0.8 }}
      animate={t.visible ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0, y: -36, scale: 0.9 }}
      transition={{ type: "spring", stiffness: 420, damping: 30 }}
      drag="y"
      dragConstraints={{ top: 0, bottom: 0 }}
      dragElastic={{ top: 0.7, bottom: 0.08 }}
      onDragEnd={(_, { offset }) => offset.y < -SWIPE_AWAY_PX && close()}
      className="group pointer-events-auto max-w-[min(27rem,calc(100vw-1.5rem))] touch-none text-left text-white drop-shadow-[0_14px_30px_rgba(0,0,0,0.75)]"
    >
      <motion.div
        initial={{ clipPath: CAPSULE }}
        animate={{ clipPath: OPENED }}
        transition={{ type: "spring", stiffness: 260, damping: 28, delay: 0.16 }}
        className="relative flex items-center gap-3 rounded-[1.75rem] bg-linear-to-b from-[#1d1a17] to-[#0e0d0c] py-1.5 pr-5 pl-1.5"
      >
        <span aria-hidden className={cn("notice-edge absolute inset-0 rounded-[1.75rem]", look.color)} />
        <span className={cn("relative", look.color)}><Emblem duration={t.duration ?? look.duration}>{options.icon ?? look.icon}</Emblem></span>
        <motion.div initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.26, duration: 0.25 }} className={cn("relative min-w-0 flex-1", body && "py-1")}>
          <p className="text-sm leading-snug font-semibold">{title}</p>
          {body && <p className="mt-0.5 text-[13px] leading-snug text-neutral-400">{body}</p>}
        </motion.div>
        {action && (
          <button type="button" onClick={() => { close(); action.onClick(); }} className="relative -mr-3 min-h-10 shrink-0 rounded-full bg-white px-4 text-xs font-semibold text-black transition hover:bg-neutral-200 active:scale-95">
            {action.label}
          </button>
        )}
        {/* Fingers swipe it away. A mouse or keyboard gets a button. */}
        <button type="button" aria-label="Dismiss" onClick={close} className="relative -mr-2.5 flex size-8 shrink-0 items-center justify-center rounded-full text-neutral-500 transition hover:bg-white/10 hover:text-white pointer-coarse:sr-only">
          <X size={14} />
        </button>
      </motion.div>
    </motion.div>
  );
}

function show(tone: Tone, title: string, options: NoticeOptions = {}): void {
  if (tone === "error") play("error");
  // Something to tap needs time to be read.
  const duration = LOOKS[tone].duration + (options.action ? 4_000 : 0);
  toast.custom((t) => <Notice t={t} tone={tone} title={title} options={options} />, { id: options.id, duration, removeDelay: 250 });
}

const ADD_CASH = { label: "Add cash", onClick: () => window.location.assign(ADD_CASH_URL) };

export const notify = {
  success: (title: string, options?: NoticeOptions) => show("success", title, options),
  info: (title: string, options?: NoticeOptions) => show("info", title, options),
  error: (title: string, options?: NoticeOptions) => show("error", title, options),
  /** Changing your mind isn't an error, so it doesn't look like one. */
  problem(error: PlayerError, title: string, options?: NoticeOptions) {
    if (error.kind === "cancelled") show("info", error.message, { id: "cancelled" });
    else show("error", title, { body: error.message, ...(error.kind === "funds" && miniPayProvider() && { action: ADD_CASH }), ...options });
  },
};

export async function copyText(text: string, done: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    notify.success(done, { id: "copied" });
  } catch {
    notify.error("Couldn't copy", { body: "Your browser blocked it.", id: "copied" });
  }
}
