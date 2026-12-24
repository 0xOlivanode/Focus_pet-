"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { useVerification } from "@/hooks/useVerification";
import { cn } from "@/lib/cn";
import { useSession } from "@/providers/session";
import { DESTINATIONS } from "./navigation";

/** On phones every page is one tap away. */
export function TabBar() {
  const path = usePathname();
  const { status } = useSession();
  const { allowed } = useVerification();
  // Until they can play, every tab would lead to the same screen.
  if (status === "signed-out" || (status === "signed-in" && !allowed)) return null;

  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-50 border-t border-neutral-900 bg-black/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden">
      <ul className="mx-auto grid max-w-md grid-cols-5">
        {DESTINATIONS.map(({ href, label, icon: Icon }) => {
          const here = path === href;
          return (
            <li key={href}>
              <Link href={href} aria-current={here ? "page" : undefined} className={cn("relative flex h-15 flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors min-[360px]:text-[11px]", here ? "text-white" : "text-neutral-500 active:text-white")}>
                {here && <motion.span layoutId="tab" aria-hidden transition={{ type: "spring", stiffness: 500, damping: 38 }} className="absolute top-0 h-0.5 w-8 rounded-full bg-gold" />}
                <Icon size={20} strokeWidth={here ? 2.2 : 1.8} />
                {label === "Leaderboard" ? "Ranks" : label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
