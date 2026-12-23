// Sound effects. They are loaded once, after the first tap, and kept ready, so
// each one plays the moment it's needed. How loud each is, is set in its file:
// iPhones ignore a volume set here.
import { readJson } from "./storage";

const VIBRATION = {
  tap: 5,
  start: 12,
  complete: [10, 50, 10],
  hatch: [10, 50, 10, 50, 20],
  "level-up": [15, 60, 15, 60, 40],
  badge: [10, 40, 15],
  confirm: [10, 40, 10],
  error: [25, 50, 25],
} as const;

export type Sound = keyof typeof VIBRATION;
const SOUNDS = Object.keys(VIBRATION) as Sound[];

export const MUTED_KEY = "focus-pet-muted";
export const isMuted = () => readJson(MUTED_KEY) === true;

/** A sound that can't start this soon would no longer match what's on the screen. */
const TOO_LATE_MS = 1_000;

let context: AudioContext | null = null;
const loaded = new Map<Sound, Promise<AudioBuffer>>();

function load(audio: AudioContext, sound: Sound): Promise<AudioBuffer> {
  let buffer = loaded.get(sound);
  if (!buffer) {
    buffer = fetch(`/sounds/${sound}.mp3`).then(async (response) => {
      if (!response.ok) throw new Error(`No sound: ${sound}`);
      return audio.decodeAudioData(await response.arrayBuffer());
    });
    buffer.catch(() => loaded.delete(sound)); // offline, perhaps: try again next time
    loaded.set(sound, buffer);
  }
  return buffer;
}

/** Browsers only allow sound after a tap, and phones pause it again after a call. */
function wake(): AudioContext {
  context ??= new AudioContext();
  if (context.state !== "running") context.resume().catch(() => {});
  return context;
}

async function start(sound: Sound): Promise<void> {
  const asked = Date.now();
  const audio = wake();
  const [buffer] = await Promise.all([load(audio, sound), audio.state === "running" || audio.resume()]);
  if (Date.now() - asked > TOO_LATE_MS) return;
  const source = audio.createBufferSource();
  source.buffer = buffer;
  source.connect(audio.destination);
  source.start();
}

/** Play a sound with its vibration, unless the player turned sounds off. */
export function play(sound: Sound): void {
  if (isMuted()) return;
  const vibration = VIBRATION[sound];
  navigator.vibrate?.(typeof vibration === "number" ? vibration : [...vibration]);
  start(sound).catch(() => {}); // no sound is never a reason to stop the game
}

/** Get ready on the first tap, and wake up again on any later one. */
export function prepareSounds(): () => void {
  const onTap = () => {
    if (isMuted()) return;
    try {
      const audio = wake();
      for (const sound of SOUNDS) void load(audio, sound).catch(() => {});
    } catch {
      // No audio on this device.
    }
  };
  document.addEventListener("click", onTap, true);
  document.addEventListener("keydown", onTap, true);
  return () => {
    document.removeEventListener("click", onTap, true);
    document.removeEventListener("keydown", onTap, true);
  };
}
