import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

interface StatusCardProps {
  icon: ReactNode;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
  /** Errors are announced to screen readers right away. */
  tone?: "neutral" | "error";
}

/** For everything that isn't content: empty lists, failures, "not yet". */
export function StatusCard({ icon, title, children, action, className, tone = "neutral" }: StatusCardProps) {
  return (
    <div role={tone === "error" ? "alert" : undefined} className={cn("flex flex-col items-center rounded-3xl border border-line bg-surface px-6 py-12 text-center", className)}>
      <div className={cn("mb-5 flex size-14 items-center justify-center rounded-2xl border bg-raised", tone === "error" ? "border-red-900/50 text-red-400" : "border-line text-neutral-300")}>
        {icon}
      </div>
      <h2 className="text-lg font-semibold text-white text-balance">{title}</h2>
      {children && <p className="mt-2 max-w-sm text-sm leading-relaxed text-neutral-400 text-pretty">{children}</p>}
      {action && <div className="mt-6 flex flex-wrap justify-center gap-3">{action}</div>}
    </div>
  );
}
