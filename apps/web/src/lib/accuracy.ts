// Win-percentage accuracy formulas (Lichess / Chess.com CAPS2 style).
// Shared by the summary API route (server) and the review tour (client) so the
// numbers always agree.

/** Convert a centipawn eval into a win probability 0–100. Capped at ±1000cp. */
export function winPercent(cp: number): number {
  const c = Math.max(-1000, Math.min(1000, cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * c)) - 1);
}

/** Per-move accuracy 0–100 from the drop in win% caused by the move. */
export function moveAccuracy(winBefore: number, winAfter: number): number {
  const loss = Math.max(0, winBefore - winAfter);
  return Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669));
}

/** Blend of arithmetic and harmonic mean — a few blunders weigh more heavily. */
export function gameAccuracy(perMove: number[]): number | null {
  if (perMove.length === 0) return null;
  const mean = perMove.reduce((a, b) => a + b, 0) / perMove.length;
  const safe = perMove.map((a) => Math.max(a, 1));
  const harmonic = safe.length / safe.reduce((s, a) => s + 1 / a, 0);
  return Math.round(((mean + harmonic) / 2) * 10) / 10;
}
