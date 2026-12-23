import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

interface PageProps {
  title?: string;
  subtitle?: ReactNode;
  /** Next to the title. */
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function Page({ title, subtitle, aside, children, className }: PageProps) {
  return (
    <main className={cn("mx-auto w-full max-w-6xl px-4 pt-7 pb-[calc(var(--tabs)+2.5rem)] sm:px-8 sm:pt-12 md:pb-16", className)}>
      {title && (
        <header className="mb-7 flex flex-col justify-between gap-4 sm:mb-9 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">{title}</h1>
            {subtitle && <div className="mt-2 text-sm text-neutral-400">{subtitle}</div>}
          </div>
          {aside}
        </header>
      )}
      {children}
    </main>
  );
}
