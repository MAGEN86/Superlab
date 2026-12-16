import { beforeEach, describe, expect, it } from 'vitest';
import type { Hero } from '../types/hero';
import { canShowInHall, hallAvailable, hallHeroOf, HallError, hallSnapshot, inventorOf, loadHall, submitToHall } from './hall';
import { resetStorageForTests, saveHero } from './storage';
import { DEFAULT_APP_CONFIG } from '../types/appConfig';

const JPEG = 'data:image/jpeg;base64,/9j/4AAQ';
const hero = (id: string, over: Partial<Hero> = {}): Hero =>
  ({
    id,
    name: `גיבור ${id}`,
    animals: [
      { id: 'lion', nameHe: 'אריה', nameEn: 'lion', emoji: '🦁' },
      { id: 'eagle', nameHe: 'נשר', nameEn: 'eagle', emoji: '🦅' },
    ],
    powers: ['עף', 'חזק', 'מהיר', 'רביעי'],
    imageUrl: JPEG,
    isMock: false,
    ...over,
  }) as Hero;

describe('🏛️ hall service', () => {
  beforeEach(() => resetStorageForTests());

  it('the hall’s copy of a hero: name, the two animals, at most 3 powers, the language', () => {
    expect(hallHeroOf(hero('a', { lang: 'en' }))).toEqual({
      name: 'גיבור a',
      animals: hero('a').animals,
      powers: ['עף', 'חזק', 'מהיר'],
      lang: 'en',
    });
  });

  it('only real AI pictures can be shown (never a demo drawing)', () => {
    expect(canShowInHall(hero('a'))).toBe(true);
    expect(canShowInHall(hero('b', { isMock: true }))).toBe(false);
    expect(canShowInHall(hero('c', { imageUrl: 'data:image/svg+xml;base64,PHN2Zz4=' }))).toBe(false);
  });

  it('without accounts (local development) the door shows in dev only', () => {
    expect(hallAvailable(DEFAULT_APP_CONFIG.features, false)).toBe(import.meta.env.DEV);
  });

  it('demo hall: made of this device’s heroes; showing one marks it mine with the nickname', async () => {
    saveHero(hero('a'));
    saveHero(hero('b'));
    const hall = await loadHall();
    expect(hall.demo).toBe(true);
    expect(hall.entries).toHaveLength(2);
    expect(hall.mine).toBeNull();

    expect(await submitToHall(hero('a'), { name: 'ד״ר נמר', emoji: '🐯' })).toBe('approved');
    const after = hallSnapshot()!;
    expect(after.mine).toMatchObject({ heroId: 'a', status: 'approved' });
    expect(after.entries[0]).toMatchObject({ mine: true, nickname: 'ד״ר נמר', emoji: '🐯' });
    expect(after.entries.filter((e) => e.hero.name === 'גיבור a')).toHaveLength(1);
  });

  it('a nickname and a real picture are needed first', async () => {
    await expect(submitToHall(hero('a'), {})).rejects.toEqual(new HallError('nickname'));
    await expect(submitToHall(hero('b', { isMock: true }), { name: 'נמר' })).rejects.toMatchObject({ code: 'picture' });
  });
});

describe('⏰ hallWeekEnds', () => {
  it('the next Friday at 12:00 Israel time (winter UTC+2, summer UTC+3)', async () => {
    const { hallWeekEnds } = await import('./hall');
    expect(new Date(hallWeekEnds(Date.parse('2026-12-15T10:00:00Z'))).toISOString()).toBe('2026-12-18T10:00:00.000Z');
    expect(new Date(hallWeekEnds(Date.parse('2026-12-18T09:59:00Z'))).toISOString()).toBe('2026-12-18T10:00:00.000Z');
    expect(new Date(hallWeekEnds(Date.parse('2026-12-18T10:00:00Z'))).toISOString()).toBe('2026-12-25T10:00:00.000Z');
    expect(new Date(hallWeekEnds(Date.parse('2026-07-01T12:00:00Z'))).toISOString()).toBe('2026-07-03T09:00:00.000Z');
  });
});

describe('🧑‍🔬 inventorOf', () => {
  const t = () => '🦉 פרופסור ינשופי';
  it("a child's hero and a lab hero with the owner's nickname show the nickname; a lab hero without one – the professor", () => {
    expect(inventorOf({ emoji: '🐯', nickname: 'ברק' }, t)).toBe('🐯 ברק');
    expect(inventorOf({ emoji: '🦁', nickname: 'ד״ר מגן', house: true }, t)).toBe('🦁 ד״ר מגן');
    expect(inventorOf({ emoji: '🦉', nickname: '', house: true }, t)).toBe('🦉 פרופסור ינשופי');
  });
});
