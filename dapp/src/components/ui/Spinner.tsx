import { cn } from "@/lib/cn";

export function Spinner({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("inline-block size-5 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent opacity-70", className)} />
  );
}
