import { cn } from "@/lib/cn";

/** A grey stand-in, the size of what is still loading. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-pulse rounded-2xl bg-neutral-900", className)} />;
}
