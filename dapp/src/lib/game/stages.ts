// The ten levels of a pet. XP is earned by focusing, one per second, so they
// begin at 3, 15, 40, 90, 180, 320, 550, 900 and 1,500 hours. Each takes longer
// than the one before. A streak (up to +20%), a spirit (up to +10%) and a 2x
// boost add up to 2.6 times the speed; the numbers are meant to be hard even so.
//
// The contract knows nothing about levels, only XP. Items that unlock at a level
// store that level's XP on-chain, so after changing `from` here, run
// contracts/scripts/add-items.js again.

export interface Stage {
  level: number;
  name: string;
  /** XP where this level begins. */
  from: number;
  /** One line about it, shown when the pet gets there. */
  line: string;
  image: string;
}

const LEVELS: readonly Omit<Stage, "level" | "image">[] = [
  { name: "Ember", from: 0, line: "Something is glowing inside. Give it time." },
  { name: "Glitch", from: 10_800, line: "The shell cracked. Something looked back." },
  { name: "Byte", from: 54_000, line: "Out of the shell and taking notes." },
  { name: "Spark", from: 144_000, line: "Wings are in. The core just came online." },
  { name: "Volt", from: 324_000, line: "Fully charged and never sitting still." },
  { name: "Rogue", from: 648_000, line: "First armour. First flight. No looking back." },
  { name: "Titan", from: 1_152_000, line: "Heavy plates, a bigger core, and nothing left to prove." },
  { name: "Nova", from: 1_980_000, line: "Wings of pure light. People stop and stare." },
  { name: "Zenith", from: 3_240_000, line: "Molten gold from horn to tail. Very few get here." },
  { name: "Eternal", from: 5_400_000, line: "Made of starlight. There is nothing above this." },
];

export const STAGES: readonly Stage[] = LEVELS.map((stage, i) => ({ ...stage, level: i + 1, image: `/pets/${i + 1}.webp` }));

export const EGG = STAGES[0];

export function stageFor(xp: number): Stage {
  return STAGES.findLast((stage) => xp >= stage.from) ?? EGG;
}

export interface Growth {
  stage: Stage;
  /** Null at the last level. */
  next: Stage | null;
  /** 0 to 100, on the way to the next level. */
  percent: number;
  xpToNext: number;
}

export function growthFor(xp: number): Growth {
  const stage = stageFor(xp);
  const next = STAGES[stage.level] ?? null;
  if (!next) return { stage, next, percent: 100, xpToNext: 0 };
  return { stage, next, percent: ((xp - stage.from) / (next.from - stage.from)) * 100, xpToNext: next.from - xp };
}
