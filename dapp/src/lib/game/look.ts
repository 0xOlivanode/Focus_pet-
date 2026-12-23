// Where outfits sit on each pet. Everything is a fraction of the pet's square
// picture, so it lines up at any size. Every pet faces the camera with its head
// in the middle, which is why a few numbers per level are enough.

export type Slot = "head" | "eyes" | "spirit" | "aura" | "scene";
export const SLOTS: readonly Slot[] = ["head", "eyes", "spirit", "aura", "scene"];

interface Face {
  /** The middle of the face, left to right. */
  x: number;
  /** The top of the skull, below any spike or horn. */
  top: number;
  /** How wide the head is where a hat's brim goes. */
  width: number;
  eyesY: number;
  /** From the outside of one eye to the outside of the other. */
  eyesWidth: number;
}

/** By level, starting at 1. */
const FACES: readonly Face[] = [
  { x: 0.5, top: 0.075, width: 0.44, eyesY: 0.4, eyesWidth: 0.42 },
  { x: 0.5, top: 0.09, width: 0.44, eyesY: 0.31, eyesWidth: 0.39 },
  { x: 0.515, top: 0.095, width: 0.44, eyesY: 0.285, eyesWidth: 0.43 },
  { x: 0.503, top: 0.075, width: 0.37, eyesY: 0.255, eyesWidth: 0.37 },
  { x: 0.486, top: 0.08, width: 0.31, eyesY: 0.222, eyesWidth: 0.31 },
  { x: 0.503, top: 0.068, width: 0.26, eyesY: 0.182, eyesWidth: 0.265 },
  { x: 0.5, top: 0.075, width: 0.235, eyesY: 0.192, eyesWidth: 0.23 },
  { x: 0.497, top: 0.08, width: 0.21, eyesY: 0.19, eyesWidth: 0.205 },
  { x: 0.497, top: 0.1, width: 0.225, eyesY: 0.23, eyesWidth: 0.225 },
  { x: 0.503, top: 0.13, width: 0.215, eyesY: 0.243, eyesWidth: 0.215 },
];

const faceOf = (level: number) => FACES[Math.min(Math.max(level, 1), FACES.length) - 1];

/** Share of a round avatar that the eyes fill. The rest is cheeks and forehead. */
const EYES_IN_AVATAR = 0.62;

/** Where to put a pet's picture so that its face fills a square, as fractions of that square. */
export function portraitOf(level: number): { size: number; left: number; top: number } {
  if (level <= 1) return { size: 0.86, left: 0.07, top: 0.07 }; // an egg has no face yet
  const face = faceOf(level);
  const size = EYES_IN_AVATAR / face.eyesWidth;
  return { size, left: 0.5 - face.x * size, top: 0.47 - face.eyesY * size };
}

/** How an item is worn. Sizes are in head widths (hats) or eye widths (glasses). */
export interface Fit {
  width: number;
  /** Hats: how far the bottom edge comes down over the head. Glasses: how far off the eyes.
   *  Spirits: how high they float. */
  drop: number;
}

export interface Placement {
  /** The middle of the item. */
  x: number;
  width: number;
  /** One of these is set: hats hang from their bottom edge, the rest from their middle. */
  bottom?: number;
  middle?: number;
}

/** Spirits stand on the ground at the pet's right hand, clear of every wing and tail. */
const SPIRIT = { x: 0.1, width: 0.31, bottom: 0.985 };

export function placementOf(slot: "head" | "eyes" | "spirit", level: number, fit: Fit): Placement {
  if (slot === "spirit") return { x: SPIRIT.x, width: SPIRIT.width * fit.width, bottom: SPIRIT.bottom - fit.drop };
  const face = faceOf(level);
  if (slot === "head") return { x: face.x, width: face.width * fit.width, bottom: face.top + face.width * fit.drop };
  return { x: face.x, width: face.eyesWidth * fit.width, middle: face.eyesY + face.eyesWidth * fit.drop };
}
