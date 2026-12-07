import { describe, expect, it } from 'vitest';
import { PERSONALITY_IDEAS, POWERS, WEAR } from '../data/options';
import { ENGLISH_COVERAGE, heroItemName, personalityText, PERSONALITY_EN_KEYS, villainName } from './options';

describe('option names in English', () => {
  it('every built-in animal, power, outfit item, place and villain has an English name', () => {
    for (const [list, covered] of Object.entries(ENGLISH_COVERAGE)) expect(covered(), list).toBe(true);
  });

  it('every built-in personality idea has an English name', () => {
    expect([...PERSONALITY_EN_KEYS].sort()).toEqual([...PERSONALITY_IDEAS].sort());
  });

  it('shows a saved hero’s Hebrew items in English, and keeps the child’s own words', () => {
    expect(heroItemName(POWERS[0].labelHe, 'power', 'en')).toBe('Flying');
    expect(heroItemName(WEAR[0].labelHe, 'outfit', 'en')).toBe('Cape');
    expect(heroItemName('כוח מיוחד שלי', 'power', 'en')).toBe('כוח מיוחד שלי');
    expect(heroItemName(POWERS[0].labelHe, 'power', 'he')).toBe(POWERS[0].labelHe);
  });

  it('translates a joined personality phrase by phrase', () => {
    expect(personalityText('אמיץ מאוד 🦁, קצת שובב 😜', 'en')).toBe('Very brave 🦁, A bit mischievous 😜');
    expect(villainName('רובוט שובב 🤖', 'en')).toBe('A naughty robot 🤖');
  });
});
