import { describe, expect, it, vi } from 'vitest';
import { animal, kikiDraft } from '../test/fixtures';
import type { Hero, StorySettings } from '../types/hero';
import type { PendingBook } from '../types/pending';
import { generateHero } from './aiService';
import { mockStoryPlan } from './mock/storyTexts';
import { AiError, PictureFailedError, type LiveProvider } from './providers/types';
import { plainWords } from './niqqud';
import { containsHebrew } from './safety';
import { bookSpeechTexts, endSpeech, generateStory, parseStoryPlan, STORY_INSTRUCTIONS, STORY_READER_RULE } from './storyService';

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

describe('every place and every kind of story', () => {
  it('writes a full demo book for each one (Hebrew text, valid picture)', async () => {
    const hero = await makeHero();
    const { ARENAS, STORY_TONES } = await import('../data/adventureOptions');
    expect(ARENAS.length).toBe(8);
    expect(STORY_TONES.length).toBe(6);
    for (const arena of ARENAS) {
      for (const tone of STORY_TONES) {
        const story = await generateStory(hero, settings({ arena: arena.id, tone: tone.id, pageCount: 3 }), { provider: null, mockDelayMs: 0 });
        expect(story.pages).toHaveLength(3);
        expect(story.title).toContain('קיקי');
        story.pages.forEach((p) => {
          expect(containsHebrew(p.text)).toBe(true);
          expect(decodeURIComponent(p.imageUrl)).toContain('</svg>');
        });
      }
    }
  });
});

/** Calls that wrote the book (not the niqqud calls that follow). */
const writes = (fn: { mock: { calls: Parameters<LiveProvider['generateJson']>[] } }) => fn.mock.calls.filter((c) => c[0] === STORY_INSTRUCTIONS).length;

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
    expect(generateJson.mock.calls[0][2]).toMatchObject({ quality: 'best' }); // the stronger text model writes the book
  });

  it('foreign letters in the Hebrew ("המצחיχη") → the text is written again once; still wrong → they are cleaned out', async () => {
    const plan = (title: string) => JSON.stringify({ title, pages: [{ text: 'עמוד ראשון.' }, { text: 'עמוד שני.' }, { text: 'עמוד שלישי.' }] });
    const fixed = vi.fn<LiveProvider['generateJson']>().mockResolvedValueOnce(plan('ההרפתקה המצחיχη')).mockResolvedValueOnce(plan('ההרפתקה המצחיקה'));
    const once: LiveProvider = { name: 'gemini', canGenerateImages: false, generateJson: fixed, generateImage: vi.fn() };
    expect((await generateStory(await makeHero(), settings({ pageCount: 3 }), { provider: once })).title).toBe('ההרפתקה המצחיקה');
    expect(writes(fixed)).toBe(2);

    const stuck = vi.fn<LiveProvider['generateJson']>().mockResolvedValue(plan('ההרפתקה המצחיχη של קיקי'));
    const twice: LiveProvider = { name: 'gemini', canGenerateImages: false, generateJson: stuck, generateImage: vi.fn() };
    expect((await generateStory(await makeHero(), settings({ pageCount: 3 }), { provider: twice })).title).toBe('ההרפתקה המצחי של קיקי');
    expect(writes(stuck)).toBe(2);
  });

  it('a clean Hebrew text (with emoji or an English word) is accepted the first time', async () => {
    const generateJson = vi.fn<LiveProvider['generateJson']>().mockResolvedValue(JSON.stringify({ title: 'קיקי ו-BOOM 💥', pages: [{ text: 'בום!' }, { text: 'ב' }, { text: 'ג' }] }));
    const provider: LiveProvider = { name: 'gemini', canGenerateImages: false, generateJson, generateImage: vi.fn() };
    expect((await generateStory(await makeHero(), settings({ pageCount: 3 }), { provider })).title).toBe('קיקי ו-BOOM 💥');
    expect(writes(generateJson)).toBe(1);
  });

  it('Hebrew pages get niqqud (shown and read aloud); an added word is never taken; the title is saved plain', async () => {
    const generateJson = vi.fn<LiveProvider['generateJson']>(async (instructions, input) => {
      if (instructions === STORY_INSTRUCTIONS) return JSON.stringify({ title: 'קיקי בים', pages: [{ text: 'קיקי שט.' }, { text: 'דג קטן' }, { text: 'שלום ים' }] });
      if (input === 'דג קטן') return JSON.stringify({ text: 'דָּג קָטָן' });
      if (input === 'שלום ים') return JSON.stringify({ text: 'שָׁלוֹם יָם גָּדוֹל' }); // a word added → only the marks are taken
      return '{}';
    });
    const provider: LiveProvider = { name: 'gemini', canGenerateImages: false, generateJson, generateImage: vi.fn() };
    const onText = vi.fn();
    const story = await generateStory(await makeHero(), settings({ pageCount: 3 }), { provider, onText });
    expect(story.pages.map((p) => p.text)).toEqual(['קיקי שט.', 'דָּג קָטָן', 'שָׁלוֹם יָם']);
    expect(story.title).toBe('קיקי בים');
    expect(onText.mock.calls[0][0].pages).toEqual(story.pages.map((p) => p.text)); // the voice records the pointed words
    expect(generateJson.mock.calls.find((c) => c[1] === 'דג קטן')?.[2]).toMatchObject({ quality: 'best', thinking: 'low' });
  });

  it('the title and end page get their read-aloud niqqud with the book (kept apart; the title shown stays plain)', async () => {
    const hero = await makeHero();
    const end = endSpeech(hero.name);
    const generateJson = vi.fn<LiveProvider['generateJson']>(async (instructions, input) => {
      if (instructions === STORY_INSTRUCTIONS) return JSON.stringify({ title: 'קיקי בים 🌊', pages: [{ text: 'א' }, { text: 'ב' }, { text: 'ג' }] });
      if (input === 'קיקי בים') return JSON.stringify({ text: 'קִיקִי בַּיָּם' }); // read-aloud text: no emoji
      if (input === end) return JSON.stringify({ text: end.replace('הסוף', 'הַסּוֹף') });
      return '{}';
    });
    const provider: LiveProvider = { name: 'gemini', canGenerateImages: false, generateJson, generateImage: vi.fn() };
    const story = await generateStory(hero, settings({ pageCount: 3 }), { provider });
    expect(story.title).toBe('קיקי בים 🌊');
    expect(story.speech).toEqual({ 'קיקי בים': 'קִיקִי בַּיָּם', [end]: end.replace('הסוף', 'הַסּוֹף') });
  });

  it('an English book gets no niqqud call; the demo texts of a live Hebrew book do', async () => {
    const generateJson = vi.fn<LiveProvider['generateJson']>().mockResolvedValue(JSON.stringify({ title: 'Kiki at sea', pages: [{ text: 'One.' }, { text: 'Two.' }, { text: 'Three.' }] }));
    const provider: LiveProvider = { name: 'gemini', canGenerateImages: false, generateJson, generateImage: vi.fn() };
    await generateStory(await makeHero(), settings({ pageCount: 3 }), { provider, lang: 'en' });
    expect(generateJson).toHaveBeenCalledTimes(1);

    // The writer failed → demo words, still shown with niqqud.
    const writerDown = vi.fn<LiveProvider['generateJson']>(async (instructions, input) => {
      if (instructions === STORY_INSTRUCTIONS) throw new Error('down');
      return JSON.stringify({ text: input.replace(/[א-ת]{2,}/g, (w) => `${w[0]}ָ${w.slice(1)}`) });
    });
    const story = await generateStory(await makeHero(), settings({ pageCount: 3 }), { provider: { ...provider, generateJson: writerDown } });
    expect(story.isMock).toBe(true);
    story.pages.forEach((p) => expect(plainWords(p.text)).toEqual([]));
  });

  it("the end page is pointed first, and its niqqud of the hero's name goes with every other page", async () => {
    const generateJson = vi.fn<LiveProvider['generateJson']>(async (instructions, input) => {
      if (instructions === STORY_INSTRUCTIONS) return JSON.stringify({ title: 'קיקי בים', pages: [{ text: 'קיקי שט.' }, { text: 'קיקי צף.' }, { text: 'קיקי ישן.' }] });
      return JSON.stringify({ text: input.replace('קיקי', 'קִיקִי').replace('הסוף. כל הכבוד', 'הַסּוֹף. כָּל הַכָּבוֹד') });
    });
    await generateStory(await makeHero(), settings({ pageCount: 3 }), { provider: { name: 'gemini', canGenerateImages: false, generateJson, generateImage: vi.fn() } });
    const [first, ...rest] = generateJson.mock.calls.filter((c) => c[0] !== STORY_INSTRUCTIONS);
    expect(first[1]).toBe('הסוף. כל הכבוד, קיקי!');
    expect(rest.length).toBeGreaterThan(0);
    rest.forEach((c) => expect(c[0]).toContain('קִיקִי'));
  });

  it('draws a busy page again after a pause', async () => {
    const hero = await makeHero();
    const generateImage = vi
      .fn<LiveProvider['generateImage']>()
      .mockResolvedValueOnce('data:image/png;base64,T0s=')
      .mockRejectedValueOnce(new AiError('AI request failed (429)', 429))
      .mockResolvedValue('data:image/png;base64,QUdBSU4=');
    const provider: LiveProvider = { name: 'gemini', canGenerateImages: true, generateJson: vi.fn().mockResolvedValue('{}'), generateImage };
    const story = await generateStory(hero, settings({ pageCount: 3 }), { provider, pictureRetryDelaysMs: [0, 0] });
    expect(generateImage).toHaveBeenCalledTimes(4);
    expect(story.pages.map((p) => p.imageUrl.startsWith('data:image/svg+xml'))).toEqual([false, false, false]);
    // no reference image for SVG mock heroes
    expect(generateImage.mock.calls[0][0].referenceImage).toBeUndefined();
  });

  it('a page that keeps failing stops the book with an error – never demo (emoji) pages', async () => {
    const hero = await makeHero();
    const generateImage = vi.fn<LiveProvider['generateImage']>().mockResolvedValueOnce('data:image/png;base64,T0s=').mockRejectedValue(new AiError('x', 503));
    const provider: LiveProvider = { name: 'openai', canGenerateImages: true, generateJson: vi.fn().mockRejectedValue(new Error('down')), generateImage };
    const err = await generateStory(hero, settings({ pageCount: 3 }), { provider, pictureRetryDelaysMs: [0, 0] }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(PictureFailedError);
    expect(generateImage).toHaveBeenCalledTimes(4); // page 1 + page 2 three times, page 3 never
  });

  it('the daily limit is not tried again', async () => {
    const hero = await makeHero();
    const generateImage = vi.fn<LiveProvider['generateImage']>().mockRejectedValue(new AiError('AI request failed (429): daily picture limit reached', 429));
    const provider: LiveProvider = { name: 'gemini', canGenerateImages: true, generateJson: vi.fn().mockResolvedValue('{}'), generateImage };
    const err = await generateStory(hero, settings({ pageCount: 3 }), { provider, pictureRetryDelaysMs: [0, 0] }).catch((e: unknown) => e);
    expect((err as PictureFailedError).reason).toBe('daily-limit');
    expect(generateImage).toHaveBeenCalledTimes(1);
  });
});

describe('generateStory – two heroes (a friend joins)', () => {
  const makeFriend = (): Promise<Hero> =>
    generateHero(kikiDraft({ name: 'בובו', animals: [animal('dolphin'), animal('cat')], artStyle: 'pixar' }), { mockDelayMs: 0, provider: null });

  it('Mock Mode: the friend is in the text, both bibles are in every prompt and the book remembers the friend', async () => {
    const [hero, friend] = [await makeHero(), await makeFriend()];
    const story = await generateStory(hero, settings({ pageCount: 3 }), { provider: null, mockDelayMs: 0, friend });
    expect(story.friend).toEqual({ heroId: friend.id, name: 'בובו' });
    expect(story.title).toContain('קיקי ובובו');
    expect(story.pages[0].text).toContain('בובו');
    expect(story.pages.at(-1)?.text).toContain('קיקי ובובו');
    story.pages.forEach((p) => {
      expect(p.imagePrompt).toContain(hero.characterBible.visualSummary);
      expect(p.imagePrompt).toContain(friend.characterBible.visualSummary);
      // one look for the whole book: the main hero's style
      expect(p.imagePrompt).toContain(hero.characterBible.artStyle);
      expect(p.imagePrompt).not.toContain(friend.characterBible.artStyle);
      expect(containsHebrew(p.imagePrompt)).toBe(false);
    });
  });

  it('Live: the writer hears about the friend and every picture gets both hero pictures in order', async () => {
    const hero = { ...(await makeHero()), imageUrl: 'data:image/jpeg;base64,SEVSTw==' };
    const friend = { ...(await makeFriend()), imageUrl: 'data:image/jpeg;base64,RlJJRU5E' };
    const generateJson = vi.fn<LiveProvider['generateJson']>().mockResolvedValue('{}');
    const generateImage = vi.fn<LiveProvider['generateImage']>().mockResolvedValue('data:image/png;base64,UEFHRQ==');
    const provider: LiveProvider = { name: 'gemini', canGenerateImages: true, generateJson, generateImage };
    await generateStory(hero, settings({ pageCount: 3 }), { provider, friend });
    const input = JSON.parse(generateJson.mock.calls[0][1]) as { friend?: { name: string; animals: string[] } };
    expect(input.friend).toMatchObject({ name: 'בובו', animals: ['דולפין', 'חתול'] });
    expect(generateImage).toHaveBeenCalledTimes(3);
    expect(generateImage.mock.calls[0][0]).toMatchObject({ referenceImage: hero.imageUrl, extraReferenceImages: [friend.imageUrl] });
  });

  it('a friend without a real picture (or the hero itself) is not sent as a reference', async () => {
    const hero = { ...(await makeHero()), imageUrl: 'data:image/jpeg;base64,SEVSTw==' };
    const generateImage = vi.fn<LiveProvider['generateImage']>().mockResolvedValue('data:image/png;base64,UEFHRQ==');
    const provider: LiveProvider = { name: 'gemini', canGenerateImages: true, generateJson: vi.fn().mockResolvedValue('{}'), generateImage };
    await generateStory(hero, settings({ pageCount: 3 }), { provider, friend: await makeFriend() });
    expect(generateImage.mock.calls[0][0].extraReferenceImages).toBeUndefined();
    const alone = await generateStory(hero, settings({ pageCount: 3 }), { provider, friend: hero });
    expect(alone.friend).toBeUndefined();
  });
});

describe('parseStoryPlan', () => {
  it('takes the place of every page and the fixed look of the cast on it', async () => {
    const fallback = mockStoryPlan(await makeHero(), settings({ pageCount: 3 }));
    const cast = [{ id: 'robot', look: 'a small round blue robot with one big eye.' }, { id: 'bad', look: 'רובוט' }];
    const page = (action: string, extra: object) => ({ text: 'טקסט', action, ...extra });
    const plan = parseStoryPlan(
      JSON.stringify({ title: 'שֵׁם', cast, pages: [page('waving', { setting: 'a sunny kitchen', with: ['robot', 'bad', 'nobody'] }), page('flying', { setting: 'במטבח', with: 'robot' }), null] }),
      fallback,
    );
    expect(plan.title).toBe('שם'); // the writer's own niqqud is taken off (it is added later, to all the same way)
    expect(plan.pages[0].scene).toMatchObject({ action: 'waving', setting: 'a sunny kitchen', others: 'a small round blue robot with one big eye' });
    expect(plan.pages[1].scene.setting).toBe(fallback.pages[1].scene.setting);
    expect(plan.pages[1].scene.others).toBeUndefined();
    expect(plan.pages[2]).toEqual(fallback.pages[2]);
  });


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

describe('read-aloud ready with the book', () => {
  it('tells the words (title + pages) BEFORE the first picture is drawn', async () => {
    const events: string[] = [];
    const story = await generateStory(await makeHero(), settings({ pageCount: 3 }), {
      provider: null,
      mockDelayMs: 0,
      onText: ({ title, pages }) => events.push(`text:${title}|${pages.length}`),
      onProgress: (done) => events.push(`picture:${done}`),
    });
    expect(events).toEqual([`text:${story.title}|3`, 'picture:1', 'picture:2', 'picture:3']);
  });

  it('bookSpeechTexts = cover, every page, then the end page (what StoryBook reads)', () => {
    expect(bookSpeechTexts('הכותרת', ['עמוד 1', 'עמוד 2'], 'קיקי ובובו')).toEqual(['הכותרת', 'עמוד 1', 'עמוד 2', endSpeech('קיקי ובובו')]);
    expect(endSpeech('קיקי')).toBe('הסוף. כל הכבוד, קיקי!');
  });
});

describe('generateStory – a book cut off half way goes on (pendingWork)', () => {
  it('every page picture has its own key, and the book is saved after the words and after every page', async () => {
    const hero = await makeHero();
    const generateImage = vi.fn<LiveProvider['generateImage']>().mockResolvedValue('data:image/png;base64,T0s=');
    const provider: LiveProvider = { name: 'gemini', canGenerateImages: true, generateJson: vi.fn().mockResolvedValue('{}'), generateImage };
    const checkpoints: PendingBook[] = [];
    const story = await generateStory(hero, settings({ pageCount: 3 }), { provider, onCheckpoint: (b) => checkpoints.push(b) });
    expect(checkpoints.map((b) => b.pages.length)).toEqual([0, 1, 2, 3]);
    const { jobId } = checkpoints[0];
    expect(generateImage.mock.calls.map((c) => c[0].key)).toEqual([`${jobId}-0`, `${jobId}-1`, `${jobId}-2`]);
    expect(story.id).toBe(jobId); // saving the same book twice never makes two books
    expect(checkpoints[0].plan.title).toBe(story.title);
  });

  it('resume: the words and the drawn pages are kept – only the missing pages are drawn, with the same keys', async () => {
    const hero = await makeHero();
    const first = vi.fn<LiveProvider['generateImage']>().mockResolvedValueOnce('data:image/png;base64,T0s=').mockRejectedValue(new AiError('x', 503));
    const writer = vi.fn().mockResolvedValue('{}');
    let saved: PendingBook | null = null;
    await generateStory(hero, settings({ pageCount: 3 }), {
      provider: { name: 'gemini', canGenerateImages: true, generateJson: writer, generateImage: first },
      pictureRetryDelaysMs: [],
      onCheckpoint: (b) => (saved = b),
    }).catch(() => {});
    const cut = saved as unknown as PendingBook;
    expect(cut.pages).toHaveLength(1);

    const again = vi.fn<LiveProvider['generateImage']>().mockResolvedValue('data:image/png;base64,QUdBSU4=');
    const writerAgain = vi.fn();
    const progress: number[] = [];
    const story = await generateStory(hero, settings({ pageCount: 5, tone: 'bedtime' }), {
      provider: { name: 'gemini', canGenerateImages: true, generateJson: writerAgain, generateImage: again },
      resume: cut,
      onProgress: (done) => progress.push(done),
    });
    expect(writerAgain).not.toHaveBeenCalled(); // the words are not written again
    expect(again.mock.calls.map((c) => c[0].key)).toEqual([`${cut.jobId}-1`, `${cut.jobId}-2`]);
    expect(story.pages).toHaveLength(3); // the cut-off book's settings, not the new ones
    expect(story.settings.tone).toBe('funny');
    expect(story.pages[0].imageUrl).toBe(cut.pages[0].imageUrl);
    expect(story.id).toBe(cut.jobId);
    expect(progress).toEqual([1, 2, 3]);
  });
});

describe('generateStory – "הפרופיל שלי"', () => {
  it('a reader adds the girl / boy rule + reader to the writer; the nickname goes only on the book', async () => {
    const generateJson = vi.fn<LiveProvider['generateJson']>().mockResolvedValue(JSON.stringify({ title: 'קיקי', pages: [{ text: 'א' }, { text: 'ב' }, { text: 'ג' }] }));
    const provider: LiveProvider = { name: 'gemini', canGenerateImages: false, generateJson, generateImage: vi.fn() };
    const story = await generateStory(await makeHero(), settings({ pageCount: 3 }), { provider, author: 'נועה', reader: { gender: 'girl' } });
    const [instructions, input] = generateJson.mock.calls[0];
    expect(instructions).toBe(STORY_INSTRUCTIONS + STORY_READER_RULE);
    expect(JSON.parse(input).reader).toEqual({ gender: 'girl' });
    expect(input).not.toContain('נועה');
    expect(story.author).toBe('נועה');
  });

  it('no profile → the writer gets exactly the old instructions and the book has no author', async () => {
    const generateJson = vi.fn<LiveProvider['generateJson']>().mockResolvedValue(JSON.stringify({ title: 'קיקי', pages: [{ text: 'א' }, { text: 'ב' }, { text: 'ג' }] }));
    const provider: LiveProvider = { name: 'gemini', canGenerateImages: false, generateJson, generateImage: vi.fn() };
    const story = await generateStory(await makeHero(), settings({ pageCount: 3 }), { provider });
    expect(generateJson.mock.calls[0][0]).toBe(STORY_INSTRUCTIONS);
    expect(JSON.parse(generateJson.mock.calls[0][1])).not.toHaveProperty('reader');
    expect(story).not.toHaveProperty('author');
  });
});
