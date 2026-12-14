import { describe, expect, it } from 'vitest';
import { cleanProfileName, MAX_PROFILE_NAME, newerProfile, normalizeProfile, storyReader, suggestProfileName } from './profile';

describe('profile – nickname', () => {
  it('keeps letters, digits, spaces and hyphens; squeezes spaces; cuts long names', () => {
    expect(cleanProfileName('  נועה   הגדולה ')).toBe('נועה הגדולה');
    expect(cleanProfileName('ד״ר נמר-על 7')).toBe('ד״ר נמר-על 7');
    expect(cleanProfileName('<b>Ben</b>!!')).toBe('bBenb');
    expect(cleanProfileName('א'.repeat(40))).toHaveLength(MAX_PROFILE_NAME);
  });

  it('refuses rude words (also hidden by spaces) and violent names', () => {
    expect(cleanProfileName('בן זונה')).toBe('');
    expect(cleanProfileName('s h i t')).toBe('');
    expect(cleanProfileName('Hitler')).toBe('');
    expect(cleanProfileName('רוצח')).toBe('');
    expect(cleanProfileName('🙂🙂')).toBe('');
  });

  it('🎲 suggests a valid nickname in the app language, fitting the gender in Hebrew', () => {
    const first = () => 0;
    expect(suggestProfileName('he', 'girl', first)).toBe('ד״ר נמר');
    expect(suggestProfileName('he', 'boy', () => 0.5)).toMatch(/^המדען /);
    expect(suggestProfileName('he', 'girl', () => 0.5)).toMatch(/^המדענית /);
    expect(suggestProfileName('en', undefined, first)).toBe('Dr. Tiger');
    for (let i = 0; i < 30; i++) {
      const name = suggestProfileName('he');
      expect(cleanProfileName(name)).toBe(name);
    }
  });
});

describe('profile – stored data', () => {
  it('drops unknown or bad fields', () => {
    expect(normalizeProfile(null)).toEqual({});
    expect(
      normalizeProfile({ name: 'נועה', gender: 'robot', age: '99', emoji: '💣', updatedAt: 'x', evil: 1 }),
    ).toEqual({ name: 'נועה' });
    expect(normalizeProfile({ emoji: '🦄', gender: 'girl', age: '7-9', updatedAt: '2026-12-01T00:00:00.000Z' })).toEqual({
      emoji: '🦄',
      gender: 'girl',
      age: '7-9',
      updatedAt: '2026-12-01T00:00:00.000Z',
    });
  });

  it('the copy changed last wins', () => {
    const old = { name: 'א', updatedAt: '2026-12-01T00:00:00.000Z' };
    const fresh = { name: 'ב', updatedAt: '2026-12-02T00:00:00.000Z' };
    expect(newerProfile(old, fresh)).toBe(fresh);
    expect(newerProfile(fresh, old)).toBe(fresh);
    expect(newerProfile({}, old)).toBe(old);
  });

  it('the book reader is only age / gender – never the nickname', () => {
    expect(storyReader({ name: 'נועה' })).toBeUndefined();
    expect(storyReader({ name: 'נועה', age: '4-6', gender: 'girl' })).toEqual({ age: '4-6', gender: 'girl' });
  });
});
