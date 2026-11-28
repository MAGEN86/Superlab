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

describe('outfit, gear and personality options', () => {
  it('has many wear + gear items, unique, kid-safe (safety softening leaves them unchanged)', async () => {
    const { GEAR, OUTFIT, PERSONALITY_IDEAS, WEAR } = await import('./options');
    const { softenText } = await import('../services/safety');
    expect(WEAR.length).toBeGreaterThanOrEqual(15);
    expect(GEAR.length).toBeGreaterThanOrEqual(12);
    expect(OUTFIT).toHaveLength(WEAR.length + GEAR.length);
    expect(new Set(OUTFIT.map((o) => o.labelHe)).size).toBe(OUTFIT.length);
    for (const o of OUTFIT) {
      expect(softenText(o.labelHe)).toBe(o.labelHe);
      expect(o.labelEn).toMatch(/^[a-zA-Z ,'/-]+$/);
    }
    expect(PERSONALITY_IDEAS.length).toBeGreaterThanOrEqual(15);
    for (const p of PERSONALITY_IDEAS) expect(p.lastIndexOf(' ')).toBeGreaterThan(0); // "text emoji"
  });
});
