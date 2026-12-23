const GOLD = ["#C48E57", "#e3b98a", "#ffffff", "#ffb347"];

/** Gold confetti from both sides. Loaded when it's first needed. */
export async function celebrate(size: "small" | "big" = "small"): Promise<void> {
  const { default: confetti } = await import("canvas-confetti");
  const shared = { colors: GOLD, disableForReducedMotion: true, zIndex: 300, ticks: 160, particleCount: size === "big" ? 90 : 45, spread: 70, startVelocity: 48 };
  void confetti({ ...shared, angle: 60, origin: { x: 0, y: 0.7 } });
  void confetti({ ...shared, angle: 120, origin: { x: 1, y: 0.7 } });
}
