// The weather around a pet. It shows how the pet is doing, over the plain sky and
// over any world it owns. Everything moves with transforms only, on a few layers,
// so it stays smooth on small phones.
import type { CSSProperties } from "react";
import { cn } from "@/lib/cn";
import type { Weather as Kind } from "@/lib/game/pet";
import css from "./Weather.module.css";

const vars = (values: Record<`--${string}`, string>) => values as CSSProperties;
const spread = (i: number, step: number, from: number, range: number) => `${from + ((i * step) % range)}%`;

/** How dark it gets over a world, which has no sky of its own to change. */
const GLOOM: Partial<Record<Kind, string>> = {
  cloudy: "bg-[#10141c]/35",
  windy: "bg-[#171410]/40",
  rainy: "bg-[#0a1422]/50",
  stormy: "bg-[#0a0818]/60",
  snowy: "bg-[#12203a]/35",
  ashen: "bg-[#0b0a0a]/70",
};

function Clouds({ heavy, fast }: { heavy: boolean; fast: boolean }) {
  const pace = cn(heavy && css.heavy, fast && css.fast);
  return (
    <>
      <div className={cn(css.clouds, css.far, pace)} />
      <div className={cn(css.clouds, css.near, pace)} />
    </>
  );
}

function Rain({ storm }: { storm: boolean }) {
  return (
    <>
      <div className={css.tilt} style={vars({ "--angle": storm ? "17deg" : "7deg" })}>
        <div className={cn(css.rain, css.drizzle)} />
        <div className={cn(css.rain, css.steady)} />
        {storm && <div className={cn(css.rain, css.pour)} />}
      </div>
      {Array.from({ length: storm ? 12 : 8 }, (_, i) => (
        <i key={i} className={css.splash} style={vars({ "--x": spread(i, 37.3, 3, 94), "--y": spread(i, 5.7, 3, 17), "--d": `${-(i * 0.23)}s` })} />
      ))}
    </>
  );
}

/** Gusts drawn as single strokes, and embers carried along by them. */
function Wind() {
  return (
    <>
      <svg viewBox="0 0 250 300" preserveAspectRatio="xMidYMid slice" fill="none" className="absolute inset-0 size-full">
        {[
          "M-20 86 C40 70 92 104 150 88 C190 77 196 48 176 44 C160 41 154 60 168 64",
          "M-20 128 C50 146 110 108 270 124",
          "M-20 182 C30 170 66 196 112 182 C146 171 150 146 133 142 C119 139 114 156 126 160",
          "M-20 58 C60 46 150 68 270 50",
          "M-20 218 C70 204 130 232 192 216 C222 207 226 186 210 183",
        ].map((d, i) => <path key={d} d={d} pathLength={1} className={css.gust} style={vars({ "--d": `${i * 0.9}s` })} />)}
      </svg>
      {Array.from({ length: 12 }, (_, i) => (
        <i key={i} className={css.carried} style={vars({ "--y": spread(i, 31.7, 10, 72), "--d": `${-(i * 0.47)}s`, "--t": `${2.6 + (i % 4) * 0.7}s` })} />
      ))}
    </>
  );
}

const BOLTS = [
  { main: "M62 0 62 7 61 14 63 21 64 28 63 34 63 40 61 46 61 53 61 59 59 65 57 71 54 78 51 84 49 90 51 96 50 101 48 108 45 115 46 120 44 127 41 132 39 138 37 145 36 151 35 157 32 162 30 168 28 174 31 179 30 184 31 190 30 196", branches: "M61 59 54 64 50 71 44 78 41 83 40 90 36 95 35 100 35 105M50 101 54 109 55 115 58 122 66 128 68 135 70 140 74 147 80 153M37 145 33 148 32 151 31 156 29 159 27 162 22 166 20 170 19 175" },
  { main: "M34 0 34 6 34 12 31 18 30 25 33 31 34 38 34 44 36 51 38 57 40 63 41 69 43 75 45 80 48 86 49 91 51 96 51 103 53 109 50 116 51 124 53 129 56 135 56 142 56 148 55 153 56 159 58 165 60 170 63 176 65 183 68 189 70 196", branches: "M38 57 34 63 29 70 27 77 26 82 25 88 23 92 16 98 12 103M51 96 55 102 56 109 57 116 59 122 65 129 71 135 76 141 81 148M56 142 55 145 53 148 51 152 51 156 45 161 42 165 41 168 38 172" },
] as const;

function Lightning() {
  return (
    <>
      <div className={css.flash} />
      {BOLTS.map(({ main, branches }, i) => (
        <svg key={main} viewBox="0 0 100 200" className={cn(css.bolt, i ? cn(css.second, "right-[2%]") : "left-[2%]")}>
          <path d={main} />
          <path d={branches} strokeWidth="0.7" opacity="0.8" />
        </svg>
      ))}
    </>
  );
}

function Snow() {
  return (
    <>
      <div className={cn(css.snow, css.flurry)} />
      <div className={cn(css.snow, css.flakes)} />
      <div className={css.frost} />
    </>
  );
}

/** What is left after the storm: ash coming down, and a few last sparks going up. */
function Ash() {
  return (
    <>
      <div className={cn(css.snow, css.flurry, css.ash)} />
      {Array.from({ length: 7 }, (_, i) => (
        <i key={i} className={css.spark} style={vars({ "--x": spread(i, 23.7, 24, 54), "--d": `${-(i * 1.3)}s` })} />
      ))}
    </>
  );
}

export function Weather({ kind, world }: { kind: Kind; world: boolean }) {
  if (kind === "sunny" || kind === "clear") return null;
  const storm = kind === "stormy";
  return (
    <div className="absolute inset-0 overflow-hidden">
      {world && <div className={cn("absolute inset-0", GLOOM[kind])} />}
      <Clouds heavy={storm || kind === "rainy" || kind === "ashen"} fast={kind === "windy"} />
      {storm && <Lightning />}
      {(storm || kind === "rainy") && <Rain storm={storm} />}
      {kind === "windy" && <Wind />}
      {kind === "snowy" && <Snow />}
      {kind === "ashen" && <Ash />}
    </div>
  );
}
