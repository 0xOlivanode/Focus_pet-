import type { CSSProperties, ReactNode } from "react";
import type { Outfit } from "@/config/items";
import { cn } from "@/lib/cn";
import type { Weather as Kind } from "@/lib/game/pet";
import { Weather } from "./Weather";

const SKIES: Record<Kind, { day: string; night: string }> = {
  sunny: { day: "from-[#5b2c14] via-[#2a1410] to-[#0c0808]", night: "from-[#1c1740] via-[#130f26] to-[#08070d]" },
  clear: { day: "from-[#3b2436] via-[#1d141f] to-[#0a080b]", night: "from-[#151a3c] via-[#0f1122] to-[#07070c]" },
  cloudy: { day: "from-[#363b46] via-[#1c1f26] to-[#0a0b0d]", night: "from-[#1d212c] via-[#12141b] to-[#08090b]" },
  windy: { day: "from-[#4a3a2c] via-[#231b17] to-[#0c0a09]", night: "from-[#25202e] via-[#15121b] to-[#09080b]" },
  rainy: { day: "from-[#24374a] via-[#141e29] to-[#080b0f]", night: "from-[#152334] via-[#0e151f] to-[#07090c]" },
  stormy: { day: "from-[#2e2a48] via-[#17162a] to-[#08080e]", night: "from-[#221d3d] via-[#121021] to-[#07070b]" },
  snowy: { day: "from-[#3d5876] via-[#1b2a3c] to-[#0a0e14]", night: "from-[#1b2c4a] via-[#101a2c] to-[#07090e]" },
  ashen: { day: "from-[#2b2826] via-[#171514] to-[#0a0909]", night: "from-[#1b1a1d] via-[#100f11] to-[#080708]" },
};

const spread = (i: number, step: number, from: number, range: number) => `${from + ((i * step) % range)}%`;

/** The free background. It follows the hour and how the pet is doing. */
function Sky({ weather, night }: { weather: Kind; night: boolean }) {
  const fine = weather === "sunny" || weather === "clear";
  return (
    <div className={cn("absolute inset-0 bg-linear-to-b transition-colors duration-1000", SKIES[weather][night ? "night" : "day"])}>
      {fine && <div className={cn("sky-glow absolute top-[12%] left-1/2 aspect-square w-3/5 -translate-x-1/2 rounded-full blur-3xl", night ? "bg-indigo-400/20" : "bg-orange-500/25")} />}
      {night && (fine || weather === "snowy") && Array.from({ length: 22 }, (_, i) => (
        <i key={i} className="sky-star absolute size-0.5 rounded-full bg-white/80" style={{ left: spread(i, 37.7, 2, 96), top: spread(i, 23.3, 3, 52), animationDelay: `${(i % 7) * 0.5}s` }} />
      ))}
      {fine && Array.from({ length: 9 }, (_, i) => (
        <i key={i} className="sky-mote absolute bottom-[8%] size-1 rounded-full bg-gold-light/80" style={{ left: spread(i, 41.3, 6, 88), animationDelay: `${-i}s` }} />
      ))}
      <div className="absolute inset-x-0 bottom-0 h-1/4 bg-[radial-gradient(60%_100%_at_50%_100%,rgba(196,142,87,0.28),transparent)]" />
    </div>
  );
}

interface PetSceneProps {
  world?: Outfit;
  weather?: Kind;
  night?: boolean;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}

/** Where a pet stands: a world it owns, or the sky. */
export function PetScene({ world, weather = "sunny", night = false, children, className, style }: PetSceneProps) {
  return (
    <div className={cn("relative isolate overflow-hidden bg-black", className)} style={style}>
      <div aria-hidden className="absolute inset-0 -z-10">
        {world?.image ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- already the right size */}
            <img key={world.id} src={world.image} alt="" className="size-full object-cover object-bottom" />
            <div className="absolute inset-0 bg-linear-to-b from-black/45 via-transparent to-black/50" />
          </>
        ) : (
          <Sky weather={weather} night={night} />
        )}
        <Weather kind={weather} world={!!world?.image} />
      </div>
      {children}
    </div>
  );
}
