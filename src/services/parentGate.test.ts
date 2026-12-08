import { afterEach, describe, expect, it } from 'vitest';
import { checkAnswer, closeGate, GATE_OPEN_MS, isGateOpen, makeChallenge, openGate } from './parentGate';

describe('parent gate', () => {
  afterEach(() => closeGate());

  it('asks one-digit multiplications from 4 to 9', () => {
    for (let i = 0; i < 200; i++) {
      const c = makeChallenge();
      expect(c.a).toBeGreaterThanOrEqual(4);
      expect(c.a).toBeLessThanOrEqual(9);
      expect(c.b).toBeGreaterThanOrEqual(4);
      expect(c.b).toBeLessThanOrEqual(9);
      expect(c.answer).toBe(c.a * c.b);
    }
  });

  it('accepts only the exact answer', () => {
    const c = { a: 7, b: 8, answer: 56 };
    expect(checkAnswer(c, '56')).toBe(true);
    expect(checkAnswer(c, ' 56 ')).toBe(true);
    expect(checkAnswer(c, '55')).toBe(false);
    expect(checkAnswer(c, '')).toBe(false);
    expect(checkAnswer(c, '5x6')).toBe(false);
  });

  it('stays open for a few minutes after a right answer', () => {
    expect(isGateOpen(1000)).toBe(false);
    openGate(1000);
    expect(isGateOpen(1000 + GATE_OPEN_MS - 1)).toBe(true);
    expect(isGateOpen(1000 + GATE_OPEN_MS)).toBe(false);
  });
});
