"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AccountButton } from "@/components/account/AccountButton";
import { buttonClass } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { useVerification } from "@/hooks/useVerification";
import { cn } from "@/lib/cn";
import { useSession } from "@/providers/session";
import { DESTINATIONS, isOpenPage } from "./navigation";
import { TimerPill } from "./TimerPill";

export function Navbar() {
  const path = usePathname();
  const { status, player } = useSession();
  const { allowed } = useVerification();

  return (
    <header className="fixed inset-x-0 top-0 z-50 h-(--header) border-b border-neutral-900 bg-black/90 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-[90rem] items-center justify-between gap-3 px-4 sm:px-8 lg:px-12">
        <Link href="/app" aria-label="FocusPet home" className="shrink-0">
          {/* eslint-disable-next-line @next/next/no-img-element -- an SVG has nothing to optimise */}
          <img src="/focus-pet-logo.svg" alt="FocusPet" width={150} height={48} className="h-auto w-30 lg:w-42" />
        </Link>

        {/* Until they can play, every tab would lead to the same screen. */}
        {allowed && (
          <nav aria-label="Main" className="hidden items-center md:flex">
            {DESTINATIONS.map(({ href, label }) => (
              <Link key={href} href={href} aria-current={path === href ? "page" : undefined} className={cn("relative flex min-h-11 items-center px-3 font-outfit text-sm transition-colors lg:px-5", path === href ? "text-white" : "text-neutral-400 hover:text-white")}>
                {label}
                {path === href && <span aria-hidden className="absolute inset-x-3 bottom-1 h-px bg-gold lg:inset-x-5" />}
              </Link>
            ))}
          </nav>
        )}

        <div className="flex shrink-0 items-center gap-2">
          <TimerPill />
          {player ? (
            <AccountButton />
          ) : status === "starting" ? (
            <Skeleton className="h-11 w-28 rounded-full" />
          ) : (
            isOpenPage(path) && <Link href="/app" className={buttonClass("primary", "sm")}>Sign in</Link>
          )}
        </div>
      </div>
    </header>
  );
}
