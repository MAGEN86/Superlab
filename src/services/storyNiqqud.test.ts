import { beforeEach, describe, expect, it, vi } from 'vitest';
import { kikiDraft } from '../test/fixtures';
import type { Hero, Story } from '../types/hero';
import { generateHero } from './aiService';
import { plainWords } from './niqqud';
import type { LiveProvider } from './providers/types';
import { clearSpeechCache } from './speechService';
import { endPageTexts, loadStoryNiqqud, missingNiqqud, pointedStory } from './storyNiqqud';
import { endSpeech, generateStory } from './storyService';

/** Points every Hebrew word (a kamatz after its first letter). */
const point = (text: string) => text.replace(/[א-ת]{2,}/g, (w) => `${w[0]}ָ${w.slice(1)}`);
const pointer = () => vi.fn<LiveProvider['generateJson']>(async (_i, text) => JSON.stringify({ text: point(text) }));
const providerWith = (generateJson: LiveProvider['generateJson']): LiveProvider => ({ name: 'gemini', canGenerateImages: false, generateJson, generateImage: vi.fn() });

let hero: Hero;
let old: Story;
beforeEach(async () => {
  clearSpeechCache();
  hero = await generateHero(kikiDraft(), { mockDelayMs: 0, provider: null });
  const story = await generateStory(hero, { arena: 'space', tone: 'funny', pageCount: 3 }, { mockDelayMs: 0, provider: null });
  old = { ...story, title: 'קיקי בים 🌊', pages: story.pages.map((p, i) => ({ ...p, text: `"שלום!" אמר דג ${'אבג'[i]}${'אבג'[i]} 🐟` })) };
});

describe('every Hebrew book is shown with niqqud', () => {
  it('an old plain book: title, pages and end page are asked for once and laid over the text', async () => {
    const json = pointer();
    expect(missingNiqqud(old, hero)).toHaveLength(5);
    const found = await loadStoryNiqqud(old, hero, providerWith(json));
    expect(json).toHaveBeenCalledTimes(5);
    const shown = pointedStory(old, found);
    [shown.title, ...shown.pages.map((p) => p.text), ...Object.values(endPageTexts(shown, hero))].forEach((text) => expect(plainWords(text)).toEqual([]));
    expect(shown.pages[0].text).toBe(point(old.pages[0].text)); // quotes and emoji stay
    expect(old.pages[0].text).not.toBe(shown.pages[0].text); // the saved text itself is not touched

    // Kept on the book → nothing is missing next time.
    expect(missingNiqqud({ ...old, speech: found }, hero)).toEqual([]);
  });

  it('without AI, or when it fails, the plain book is shown', async () => {
    expect(await loadStoryNiqqud(old, hero, null)).toEqual({});
    expect(await loadStoryNiqqud(old, hero, providerWith(vi.fn().mockRejectedValue(new Error('429'))))).toEqual({});
    expect(pointedStory(old).pages).toEqual(old.pages);
  });

  it('the end page has its niqqud even before the book has any', () => {
    expect(endPageTexts(old, hero)).toEqual({ end: 'הַסּוֹף', wellDone: 'כָּל הַכָּבוֹד, קיקי!' });
    const saved = { ...old, speech: { [endSpeech('קיקי')]: 'הַסּוֹף. כָּל הַכָּבוֹד, קִיקִי!' } };
    expect(endPageTexts(saved, hero).wellDone).toBe('כָּל הַכָּבוֹד, קִיקִי!');
  });

  it('an English book is left as it is', async () => {
    const english: Story = { ...old, lang: 'en', title: 'Kiki' };
    expect(missingNiqqud(english, hero)).toEqual([]);
    expect(pointedStory(english)).toBe(english);
    expect(endPageTexts(english, hero).end).toBe('The End');
  });
});
