import { describe, expect, it } from 'vitest';
import { ANIMALS, POWERS } from './options';

describe('creator options', () => {
  it('has many unique animals with Hebrew name, English name and emoji', () => {
    expect(ANIMALS.length).toBeGreaterThanOrEqual(40);
    expect(new Set(ANIMALS.map((a) => a.id)).size).toBe(ANIMALS.length);
    expect(new Set(ANIMALS.map((a) => a.nameHe)).size).toBe(ANIMALS.length);
    for (const a of ANIMALS) {
      expect(a.nameHe).toMatch(/[֐-׿]/);
      expect(a.nameEn).toMatch(/^[a-zA-Z -]+$/);
      expect(a.emoji.length).toBeGreaterThan(0);
    }
  });

  it('has many unique super-powers with an English description', () => {
    expect(POWERS.length).toBeGreaterThanOrEqual(19);
    expect(new Set(POWERS.map((p) => p.labelHe)).size).toBe(POWERS.length);
    for (const p of POWERS) expect(p.labelEn).toMatch(/^[a-zA-Z ,'-]+$/);
  });
});
