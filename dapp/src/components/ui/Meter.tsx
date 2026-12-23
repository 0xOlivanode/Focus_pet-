import { cn } from "@/lib/cn";

/** A thin bar that fills up. `value` is 0 to 100. */
export function Meter({ value, label, className, bar = "bg-gold" }: { value: number; label: string; className?: string; bar?: string }) {
  const width = Math.min(100, Math.max(0, value));
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(width)} className={cn("h-1.5 overflow-hidden rounded-full bg-white/10", className)}>
      <div className={cn("h-full origin-left rounded-full transition-transform duration-700 ease-out", bar)} style={{ transform: `scaleX(${width / 100})` }} />
    </div>
  );
}
