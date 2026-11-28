import { describe, expect, it, vi } from 'vitest';
import type { Hero, Story } from '../types/hero';
import { deleteHero, getHero, loadHeroes, loadSettings, loadStories, saveHero, saveSettings, saveStory, STORAGE_KEYS } from './storage';

const hero = (id: string, variant = 0): Hero => ({
  id,
  animals: [
    { id: 'parrot', nameHe: 'תוכי', nameEn: 'parrot', emoji: '🦜' },
    { id: 'deer', nameHe: 'אייל', nameEn: 'deer', emoji: '🦌' },
  ],
  fusionLayout: 'top-bottom',
  artStyle: 'comic',
  name: 'קיקי',
  powers: [],
  outfit: [],
  colors: [],
  description: '',
  stats: { strength: 3, speed: 3, wisdom: 3, humor: 3 },
  imageUrl: 'data:image/svg+xml,',
  characterBible: {
    visualSummary: '',
    costumeAndGear: '',
    artStyle: '',
    colorPalette: [],
    personality: '',
    negativePrompt: '',
  },
  variant,
  isMock: true,
  createdAt: '',
  updatedAt: '',
});

describe('storage', () => {
  it('returns an empty list when nothing is stored or data is corrupt', () => {
    expect(loadHeroes()).toEqual([]);
    localStorage.setItem(STORAGE_KEYS.heroes, '{not json');
    expect(loadHeroes()).toEqual([]);
  });

  it('saves, upserts and deletes heroes (newest first)', () => {
    saveHero(hero('a'));
    saveHero(hero('b'));
    expect(loadHeroes().map((h) => h.id)).toEqual(['b', 'a']);

    saveHero(hero('a', 2));
    expect(loadHeroes()).toHaveLength(2);
    expect(getHero('a')?.variant).toBe(2);

    deleteHero('a');
    expect(loadHeroes().map((h) => h.id)).toEqual(['b']);
  });

  it('deleting a hero also deletes its stories', () => {
    saveHero(hero('a'));
    const story = (id: string, heroId: string): Story => ({
      id,
      heroId,
      title: 'סיפור',
      settings: { arena: 'space', tone: 'funny', pageCount: 3 },
      pages: [],
      isMock: true,
      createdAt: '',
    });
    saveStory(story('s1', 'a'));
    saveStory(story('s2', 'b'));
    expect(loadStories('a')).toHaveLength(1);
    deleteHero('a');
    expect(loadStories().map((s) => s.id)).toEqual(['s2']);
  });

  it('stores parent settings with defaults', () => {
    expect(loadSettings()).toEqual({ demoMode: false, ttsVoice: 'Kore', sounds: true });
    saveSettings({ demoMode: true, ttsVoice: 'Kore', sounds: true });
    expect(loadSettings().demoMode).toBe(true);
  });

  it('reports a failed write instead of throwing (quota exceeded)', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    expect(saveHero(hero('z'))).toBe(false);
    spy.mockRestore();
  });
});
