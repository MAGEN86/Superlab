import { describe, expect, it, vi } from 'vitest';
import { kikiDraft } from '../test/fixtures';
import type { Hero, StorySettings } from '../types/hero';
import { generateHero } from './aiService';
import { mockStoryPlan } from './mock/storyTexts';
import type { LiveProvider } from './providers/types';
import { containsHebrew } from './safety';
import { generateStory, parseStoryPlan } from './storyService';

const settings = (overrides: Partial<StorySettings> = {}): StorySettings => ({
  arena: 'future-city',
  tone: 'funny',
  pageCount: 4,
  ...overrides,
});

const makeHero = (): Promise<Hero> => generateHero(kikiDraft(), { mockDelayMs: 0, provider: null });

describe('generateStory – Mock Mode', () => {
  it.each([3, 4, 5, 10] as const)('creates exactly %i pages', async (pageCount) => {
    const story = await generateStory(await makeHero(), settings({ pageCount }), { provider: null, mockDelayMs: 0 });
    expect(story.pages).toHaveLength(pageCount);
    expect(story.pages.map((p) => p.pageNumber)).toEqual(Array.from({ length: pageCount }, (_, i) => i + 1));
  });

  it('uses the hero name and both animals, and valid SVG scenes', async () => {
    const hero = await makeHero();
    const story = await generateStory(hero, settings(), { provider: null, mockDelayMs: 0 });
    const allText = story.pages.map((p) => p.text).join(' ');
    expect(allText).toContain('קיקי');
    expect(allText).toContain('תוכי');
    expect(allText).toContain('אייל');
    story.pages.forEach((p) => {
      expect(p.imageUrl.startsWith('data:image/svg+xml')).toBe(true);
      expect(decodeURIComponent(p.imageUrl)).toContain('</svg>');
    });
    expect(story.isMock).toBe(true);
    expect(story.heroId).toBe(hero.id);
  });

  it('injects the CharacterBible verbatim into every page prompt (consistency) with no Hebrew', async () => {
    const hero = await makeHero();
    const story = await generateStory(hero, settings({ pageCount: 5 }), { provider: null, mockDelayMs: 0 });
    story.pages.forEach((p) => {
      expect(p.imagePrompt).toContain(hero.characterBible.visualSummary);
      expect(p.imagePrompt).toContain(hero.characterBible.costumeAndGear);
      expect(p.imagePrompt).toContain(hero.characterBible.artStyle);
      expect(containsHebrew(p.imagePrompt)).toBe(false);
    });
  });

  it('softens a scary custom villain and arena', async () => {
    const story = await generateStory(await makeHero(), settings({ arena: 'custom', customArena: 'עיר מפחידה', villain: 'זומבי עם אקדח' }), {
      provider: null,
      mockDelayMs: 0,
    });
    const allText = story.pages.map((p) => p.text).join(' ');
    expect(allText).not.toContain('אקדח');
    expect(allText).not.toContain('מפחידה');
    expect(story.settings.villain).toContain('רובה מים');
  });

  it('bedtime stories end calmly', async () => {
    const story = await generateStory(await makeHero(), settings({ tone: 'bedtime', pageCount: 3 }), { provider: null, mockDelayMs: 0 });
    expect(story.pages.at(-1)?.text).toContain('לילה טוב');
  });
});

describe('generateStory – Live Mode', () => {
  it('uses model pages, square (page-filling) images and the hero image as reference', async () => {
    const hero = { ...(await makeHero()), imageUrl: 'data:image/jpeg;base64,SEVSTw==' };
    const generateImage = vi.fn<LiveProvider['generateImage']>().mockResolvedValue('data:image/png;base64,UEFHRQ==');
    const provider: LiveProvider = {
      name: 'gemini',
      canGenerateImages: true,
      generateJson: vi.fn().mockResolvedValue(
        JSON.stringify({
          title: 'קיקי והגלידה',
          pages: [
            { text: 'עמוד ראשון', action: 'waving hello' },
            { text: 'עמוד שני', action: 'flying' },
            { text: 'עמוד שלישי', action: 'dancing' },
          ],
        }),
      ),
      generateImage,
    };
    const story = await generateStory(hero, settings({ pageCount: 3 }), { provider });
    expect(story.title).toBe('קיקי והגלידה');
    expect(story.pages.map((p) => p.text)).toEqual(['עמוד ראשון', 'עמוד שני', 'עמוד שלישי']);
    expect(story.pages[1].imagePrompt).toContain('the hero is flying');
    expect(story.isMock).toBe(false);
    expect(generateImage).toHaveBeenCalledTimes(3);
    expect(generateImage.mock.calls[0][0]).toMatchObject({ aspectRatio: '1:1', referenceImage: hero.imageUrl });
  });

  it("sends the child's own plot idea (softened) to the story writer", async () => {
    const generateJson = vi.fn<LiveProvider['generateJson']>().mockResolvedValue('{}');
    const provider: LiveProvider = { name: 'gemini', canGenerateImages: false, generateJson, generateImage: vi.fn() };
    const story = await generateStory(await makeHero(), settings({ pageCount: 3, plot: 'הגיבור מוצא ביצה זוהרת ונלחם עם חרב בדם' }), { provider });
    const input = JSON.parse(generateJson.mock.calls[0][1]) as { plot: string };
    expect(input.plot).toContain('ביצה זוהרת');
    expect(input.plot).not.toContain('דם');
    expect(story.settings.plot).toBe(input.plot);
    expect(generateJson.mock.calls[0][0]).toContain('"plot"');
  });

  it('falls back per page when an image fails', async () => {
    const hero = await makeHero();
    const provider: LiveProvider = {
      name: 'openai',
      canGenerateImages: true,
      generateJson: vi.fn().mockRejectedValue(new Error('down')),
      generateImage: vi.fn().mockResolvedValueOnce('data:image/png;base64,T0s=').mockRejectedValue(new Error('500')),
    };
    const story = await generateStory(hero, settings({ pageCount: 3 }), { provider });
    expect(story.pages[0].imageUrl).toBe('data:image/png;base64,T0s=');
    expect(story.pages[1].imageUrl.startsWith('data:image/svg+xml')).toBe(true);
    expect(story.isMock).toBe(true);
    // no reference image for SVG mock heroes
    expect(vi.mocked(provider.generateImage).mock.calls[0][0].referenceImage).toBeUndefined();
  });
});

describe('parseStoryPlan', () => {
  it('keeps mock pages for missing / invalid entries and rejects Hebrew actions', async () => {
    const hero = await makeHero();
    const fallback = mockStoryPlan(hero, settings({ pageCount: 3 }));
    const plan = parseStoryPlan(JSON.stringify({ title: 'English title', pages: [{ text: 'טקסט', action: 'עף' }, { text: 123 }] }), fallback);
    expect(plan.title).toBe(fallback.title);
    expect(plan.pages[0].text).toBe('טקסט');
    expect(plan.pages[0].scene).toEqual(fallback.pages[0].scene);
    expect(plan.pages[1]).toEqual(fallback.pages[1]);
    expect(plan.pages).toHaveLength(3);
    expect(parseStoryPlan('nope', fallback)).toBe(fallback);
  });
});
