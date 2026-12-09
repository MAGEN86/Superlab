/** LabLoader's filling tube: progress by time (the AI gives none). */

/** The tube never fills past this before the work is done (a full, stuck tube is the worst wait). */
export const TUBE_MAX = 92;

/** How full the tube is after `elapsedMs` of an `expectedMs` wait: fast at first, slower and slower, never TUBE_MAX. */
export function tubePercent(elapsedMs: number, expectedMs: number): number {
  return TUBE_MAX * (1 - Math.exp((-2.2 * Math.max(0, elapsedMs)) / expectedMs));
}
