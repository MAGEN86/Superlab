/** LabLoader's filling tube: progress by time (the AI gives none). */

/** The tube never fills past this before the work is done (a full, stuck tube is the worst wait). */
export const TUBE_MAX = 92;

/** How full the tube is after `elapsedMs` of an `expectedMs` wait: fast at first, slower and slower, never TUBE_MAX. */
export function tubePercent(elapsedMs: number, expectedMs: number): number {
  return TUBE_MAX * (1 - Math.exp((-2.2 * Math.max(0, elapsedMs)) / expectedMs));
}

/**
 * A wait made of real steps (a book: write → each page → voice). Each finished step is its share of the tube; the
 * step under way eases by time toward (not into) the next share – so the tube never goes back and is never full
 * before the last step is done.
 */
export function stepsPercent(done: number, total: number, elapsedMs: number, stepMs: number): number {
  const finished = Math.min(Math.max(0, done), total);
  if (finished >= total) return 100;
  return ((finished + tubePercent(elapsedMs, stepMs) / 100) / total) * 100;
}
