import { afterEach, describe, expect, it } from 'vitest';
import { setLang } from '../i18n';
import { animal, kikiDraft } from '../test/fixtures';
import { generateHero, suggestHeroName } from './aiService';
import { parseEnhancement } from './heroEnhancer';
import { defaultHeroName, mockDescription } from './mock/heroTexts';
import { mockStoryPlan } from './mock/storyTexts';
import { speechLanguage } from './speechService';
import { bookSpeechTexts, endSpeech, generateStory, parseStoryPlan, storyPlanGarbled } from './storyService';
import { containsHebrew } from './safety';
import { createPdf } from './pdf';
import { coloringShareText, heroShareText, storyShareText } from './share';

/** Phase 4 of the English app: heroes and books made in English get English texts; Hebrew stays as it was. */
describe('English AI content', () => {
  it('writes the demo bio and names in English', () => {
    const draft = kikiDraft();
    expect(containsHebrew(mockDescription(draft, 1, 'en').replaceAll(draft.name, ''))).toBe(false);
    expect(defaultHeroName([animal('parrot'), animal('deer')], 'en')).toBe('Parrot-Deer');
    expect(defaultHeroName([animal('parrot'), animal('deer')])).toBe('תוכי-אייל');
    expect(containsHebrew(suggestHeroName(draft, 0, 'en'))).toBe(false);
  });

  it('a hero made in English keeps the language and an English bio (demo)', async () => {
    const hero = await generateHero(kikiDraft({ name: '' }), { mockDelayMs: 0, provider: null, lang: 'en' });
    expect(hero.lang).toBe('en');
    expect(hero.name).toBe('Parrot-Deer');
    expect(containsHebrew(hero.description)).toBe(false);
  });

  it('accepts only an English bio from the model for an English hero', () => {
    const draft = kikiDraft();
    expect(parseEnhancement(JSON.stringify({ descriptionEn: 'Kiki is a funny hero!' }), draft, 'en').description).toBe('Kiki is a funny hero!');
    expect(parseEnhancement(JSON.stringify({ descriptionEn: 'קיקי גיבור' }), draft, 'en').description).toBeUndefined();
    expect(parseEnhancement(JSON.stringify({ descriptionHe: 'Kiki' }), draft).description).toBeUndefined();
  });

  it('writes demo books in English for every story kind', async () => {
    const hero = await generateHero(kikiDraft(), { mockDelayMs: 0, provider: null, lang: 'en' });
    for (const tone of ['funny', 'adventurous', 'bedtime', 'magical', 'mystery', 'friendship'] as const) {
      const plan = mockStoryPlan(hero, { arena: 'space', tone, pageCount: 10 }, 'en');
      // The hero's name is the only thing that may stay Hebrew (the child typed it).
      const texts = [plan.title, ...plan.pages.map((p) => p.text)].map((x) => x.replaceAll(hero.name, ''));
      expect(texts.some(containsHebrew)).toBe(false);
      expect(storyPlanGarbled(plan, 'en')).toBe(false);
    }
  });

  it('an English book is saved with its language and English pages', async () => {
    const hero = await generateHero(kikiDraft({ name: 'Kiki' }), { mockDelayMs: 0, provider: null, lang: 'en' });
    const story = await generateStory(hero, { arena: 'candy-land', tone: 'funny', pageCount: 3 }, { mockDelayMs: 0, provider: null, lang: 'en' });
    expect(story.lang).toBe('en');
    expect(story.pages.some((p) => containsHebrew(p.text))).toBe(false);
  });

  it('keeps English model pages and drops Hebrew ones in an English book', () => {
    const fallback = { title: 'Fallback', pages: [{ pageNumber: 1, text: 'Mock page', scene: { action: 'a', setting: 's' } }] };
    const raw = JSON.stringify({ title: 'Kiki in Space', pages: [{ text: 'קיקי טס' }] });
    const plan = parseStoryPlan(raw, fallback as never, 'en');
    expect(plan.title).toBe('Kiki in Space');
    expect(plan.pages[0].text).toBe('Mock page');
  });

  it('reads the end page and picks the voice language by the book', () => {
    expect(endSpeech('Kiki', 'en')).toBe('The end. Well done, Kiki!');
    expect(endSpeech('קיקי')).toBe('הסוף. כל הכבוד, קיקי!');
    expect(bookSpeechTexts('Title', ['Page'], 'Kiki', 'en')).toEqual(['Title', 'Page', 'The end. Well done, Kiki!']);
    expect(speechLanguage('Once upon a time')).toBe('en-US');
    expect(speechLanguage('היה היה')).toBe('he-IL');
  });

  describe('phase 5: share texts and PDFs', () => {
    afterEach(() => setLang('he'));

    it('writes the share messages in the app language', async () => {
      const hero = await generateHero(kikiDraft({ name: 'Kiki' }), { mockDelayMs: 0, provider: null });
      expect(heroShareText(hero, 'https://x')).toContain('הכירו את Kiki');
      setLang('en');
      const text = heroShareText(hero, 'https://x');
      expect(text).toBe('🦸 Meet Kiki – 🦜 Parrot + 🦌 Deer!\nThe superhero I invented in the Superhero Lab 🧪\nhttps://x');
      expect(containsHebrew(coloringShareText(hero, ''))).toBe(false);
      const story = await generateStory(hero, { arena: 'space', tone: 'funny', pageCount: 3 }, { mockDelayMs: 0, provider: null, lang: 'en' });
      expect(storyShareText(story, hero, '')).toContain('(3 pages)');
    });

    it('marks the PDF language', async () => {
      const page = { jpeg: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), width: 10, height: 10 };
      const en = await createPdf([page], { lang: 'en', rtl: false }).text();
      expect(en).toContain('/Lang (en)');
      expect(en).not.toContain('/Direction /R2L');
      expect(await createPdf([page]).text()).toContain('/Lang (he)');
    });
  });
});
