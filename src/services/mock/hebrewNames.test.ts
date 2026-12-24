import { describe, expect, it } from 'vitest';
import { ANIMALS } from '../../data/options';
import type { AnimalChoice } from '../../types/hero';
import { definiteAnimal, FEMININE_FORMS, isFeminineAnimal } from './hebrewNames';
import { MAX_HERO_NAME, POWER_NAME_THEMES, suggestName } from './heroTexts';

const animal = (id: string): AnimalChoice => ANIMALS.find((a) => a.id === id)!;
const names = (a: string, b: string, count = 60, powers: string[] = []) =>
  Array.from({ length: count }, (_, i) => suggestName([animal(a), animal(b)], 7, i, 'he', powers));

describe('Hebrew hero names', () => {
  it('knows which animals are feminine', () => {
    const feminine = ANIMALS.filter(isFeminineAnimal).map((a) => a.nameHe);
    expect(feminine).toEqual(expect.arrayContaining(['דבורה', "ג'ירפה", 'צפרדע', 'פרת משה רבנו', 'כבשה']));
    ['אריה', 'בונה', 'צב', 'דוב קוטב'].forEach((name) => expect(feminine).not.toContain(name));
    expect(isFeminineAnimal({ id: 'own', nameHe: 'חסידה', nameEn: 'stork', emoji: '' })).toBe(true);
  });

  it('feminine animals never get a masculine word, and the other way round', () => {
    const powers = Object.keys(POWER_NAME_THEMES);
    const masculine = new Set(Object.keys(FEMININE_FORMS).filter((w) => w.startsWith('ה')));
    const feminine = new Set([...masculine].map((w) => FEMININE_FORMS[w]));
    const ending = (name: string) => name.split(' ').pop()!;
    const patternNames = (list: string[]) => list.filter((n) => !n.includes(',') && !n.includes('מארץ')).map(ending);
    patternNames(names('bee', 'giraffe', 150, powers)).forEach((w) => expect(masculine.has(w), w).toBe(false));
    patternNames(names('lion', 'eagle', 150, powers)).forEach((w) => expect(feminine.has(w), w).toBe(false));
  });

  it('every power nickname has a feminine form', () => {
    Object.values(POWER_NAME_THEMES).flatMap((t) => t.nick).forEach((w) => expect(FEMININE_FORMS[w], w).toBeDefined());
  });

  it('says "the" right for names of several words, and never glues a word to them', () => {
    expect(definiteAnimal('דוב קוטב')).toBe('דוב הקוטב');
    expect(definiteAnimal('אריה')).toBe('האריה');
    ANIMALS.forEach((a) => expect(definiteAnimal(a.nameHe), a.nameHe).not.toBeNull());
    names('ladybug', 'polar-bear').forEach((n) => expect(n).not.toMatch(/הדוב קוטב|הפרת|רבנו-|קוטב-/));
  });

  it('no name comes back, the animals take turns, and long names still fit', () => {
    const list = names('cat', 'turtle');
    expect(new Set(list).size).toBe(list.length);
    for (let i = 1; i < list.length; i++) {
      const only = (n: string) => (n.includes('חתול') ? (n.includes('צב') ? '' : 'cat') : 'turtle');
      if (only(list[i])) expect(only(list[i])).not.toBe(only(list[i - 1]));
    }
    names('brontosaurus', 'hippo').forEach((n) => expect(n.length).toBeLessThanOrEqual(MAX_HERO_NAME));
  });
});
