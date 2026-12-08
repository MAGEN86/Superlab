/**
 * "Parent gate" (Google Play Families): grown-up actions – asking for credits, sign-out,
 * the privacy page, deleting the account – first ask a multiplication question young children can't answer.
 * Once a grown-up answers right, the gate stays open for a few minutes (in memory only – a reload closes it).
 */

export interface GateChallenge {
  a: number;
  b: number;
  answer: number;
}

/** How long one right answer keeps the gate open. */
export const GATE_OPEN_MS = 5 * 60 * 1000;

let openUntil = 0;

/** Two one-digit factors 4–9, never ×1 / ×2 / ×10 (too easy) – the answer is 16…81. */
export function makeChallenge(random: () => number = Math.random): GateChallenge {
  const factor = () => 4 + Math.floor(random() * 6);
  const a = factor();
  const b = factor();
  return { a, b, answer: a * b };
}

export function checkAnswer(challenge: GateChallenge, typed: string): boolean {
  return /^\d+$/.test(typed.trim()) && Number(typed.trim()) === challenge.answer;
}

export function isGateOpen(now: number = Date.now()): boolean {
  return now < openUntil;
}

export function openGate(now: number = Date.now()): void {
  openUntil = now + GATE_OPEN_MS;
}

/** Tests only. */
export function closeGate(): void {
  openUntil = 0;
}
