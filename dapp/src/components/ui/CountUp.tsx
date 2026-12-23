"use client";

import { useEffect, useRef } from "react";
import { animate, useReducedMotion } from "framer-motion";

/** A number that runs up to its value. Written straight to the page, so React doesn't redraw for every step. */
export function CountUp({ from = 0, to, className }: { from?: number; to: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const still = useReducedMotion();
  const shown = useRef(from);
  useEffect(() => {
    const write = (n: number) => {
      shown.current = n;
      if (ref.current) ref.current.textContent = Math.round(n).toLocaleString("en-US");
    };
    if (still) return write(to);
    const run = animate(shown.current, to, { duration: 0.9, ease: [0.16, 1, 0.3, 1], onUpdate: write });
    return () => run.stop();
  }, [still, to]);
  return <span ref={ref} className={className}>{from.toLocaleString("en-US")}</span>;
}
