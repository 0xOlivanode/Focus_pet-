import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** A small fact on top of a picture. */
export function Pill({ icon, children, className, title }: { icon?: ReactNode; children: ReactNode; className?: string; title?: string }) {
  return (
    <span title={title} className={cn("inline-flex min-h-8 items-center gap-1.5 rounded-full border border-white/10 bg-black/55 px-3 text-xs font-semibold whitespace-nowrap text-white tabular-nums backdrop-blur-md", className)}>
      {icon}{children}
    </span>
  );
}
