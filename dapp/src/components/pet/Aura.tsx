import type { CSSProperties } from "react";
import { cn } from "@/lib/cn";
import css from "./Aura.module.css";

const LOOKS: Record<string, { name: string; sparks: number }> = {
  v2_aura_ember: { name: css.ember, sparks: 12 },
  v2_aura_frost: { name: css.frost, sparks: 9 },
  v2_aura_spectrum: { name: css.spectrum, sparks: 0 },
  v2_aura_solar: { name: css.solar, sparks: 8 },
  v2_aura_supernova: { name: css.supernova, sparks: 12 },
  v2_aura_void: { name: css.void, sparks: 10 },
};

/** Spread evenly but not regularly, and the same every time. */
const spark = (i: number, count: number) => ({
  "--x": `${14 + ((i * 61.8) % 72)}%`,
  "--t": `${3 + ((i * 7) % 5) * 0.6}s`,
  "--d": `${(-i * 5) / count}s`,
  "--s": `${((i % 3) - 1) * 300}%`,
}) as CSSProperties;

/** The light around a pet. `swatch` shrinks it to fit a shop tile. */
export function Aura({ id, swatch = false }: { id: string; swatch?: boolean }) {
  const look = LOOKS[id];
  if (!look) return null;
  return (
    <div aria-hidden className={cn(css.aura, look.name, swatch && css.swatch)}>
      <div className={css.glow} />
      <div className={css.ring} />
      {look.sparks > 0 && (
        <div className={css.sparks}>
          {Array.from({ length: look.sparks }, (_, i) => <i key={i} style={spark(i, look.sparks)} />)}
        </div>
      )}
    </div>
  );
}
