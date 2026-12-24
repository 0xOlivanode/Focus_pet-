import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Spinner } from "./Spinner";

type Variant = "primary" | "secondary" | "ghost" | "gold" | "danger";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-white text-black hover:bg-neutral-200",
  secondary: "border border-line bg-raised text-white hover:border-neutral-600",
  ghost: "text-neutral-400 hover:text-white",
  gold: "bg-linear-to-br from-gold to-[#d9ab74] text-black hover:brightness-110",
  danger: "border border-red-900/60 bg-red-950/40 text-red-300 hover:border-red-700",
};

const SIZES = { sm: "min-h-10 px-4 text-sm", md: "min-h-12 px-6 text-sm", lg: "min-h-14 px-8 text-base" };

export const buttonClass = (variant: Variant = "primary", size: keyof typeof SIZES = "md", className?: string) =>
  cn(
    "inline-flex select-none items-center justify-center gap-2 rounded-full font-semibold transition active:scale-[0.97]",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold",
    "disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100",
    VARIANTS[variant], SIZES[size], className,
  );

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: keyof typeof SIZES;
  loading?: boolean;
  icon?: ReactNode;
}

export function Button({ variant, size, loading = false, icon, className, children, disabled, type = "button", ...rest }: ButtonProps) {
  // Small buttons share a row with text: growing would push things around.
  const inPlace = loading && size === "sm" && !icon;
  return (
    <button type={type} disabled={disabled || loading} aria-busy={loading || undefined} className={buttonClass(variant, size, cn(inPlace && "relative", className))} {...rest}>
      {inPlace ? <Spinner className="absolute size-4" /> : loading ? <Spinner className="size-4" /> : icon}
      {inPlace ? <span className="opacity-0">{children}</span> : children}
    </button>
  );
}
