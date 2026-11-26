import { describe, expect, it } from 'vitest';
import { kikiDraft } from '../test/fixtures';
import { parseEnhancement } from './heroEnhancer';

const draft = kikiDraft();

describe('parseEnhancement (untrusted model JSON)', () => {
  it('parses a valid response, including a ```json fence', () => {
    const raw = '```json\n' + JSON.stringify({
      animalsEn: ['parrot', 'deer'],
      powersEn: ['flying', 'laser eyes', 'fire and water'],
      outfitEn: ['goggles', 'sword', 'belt'],
      personalityEn: 'playful',
      descriptionHe: 'קיקי הוא תוכי-אייל מצחיק!',
      stats: { strength: 4, speed: 5, wisdom: 2, humor: 5 },
    }) + '\n```';
    const out = parseEnhancement(raw, draft);
    expect(out.animalsEn).toEqual(['parrot', 'deer']);
    expect(out.powersEn).toHaveLength(3);
    expect(out.descriptionHe).toContain('קיקי');
    expect(out.stats).toEqual({ strength: 4, speed: 5, wisdom: 2, humor: 5 });
  });

  it('returns {} for broken JSON', () => {
    expect(parseEnhancement('not json at all', draft)).toEqual({});
  });

  it('clamps stats and drops Hebrew from English fields', () => {
    const out = parseEnhancement(
      JSON.stringify({ animalsEn: ['תוכי', 'deer'], personalityEn: 'שובב', stats: { strength: 9, speed: -2, wisdom: 'x', humor: 3.6 } }),
      draft,
    );
    expect(out.animalsEn).toBeUndefined();
    expect(out.personalityEn).toBeUndefined();
    expect(out.stats).toEqual({ strength: 5, speed: 1, wisdom: 3, humor: 4 });
  });

  it('aligns arrays to the draft length and softens text', () => {
    const out = parseEnhancement(JSON.stringify({ powersEn: ['a gun'], descriptionHe: 'יש לו אקדח' }), draft);
    expect(out.powersEn).toEqual(['a water blaster', '', '']);
    expect(out.descriptionHe).toBe('יש לו רובה מים');
  });
});
