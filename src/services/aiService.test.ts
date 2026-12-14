import { afterEach, describe, expect, it, vi } from 'vitest';
import { kikiDraft } from '../test/fixtures';
import { activeProvider, generateHero, isMockMode, softenDraft, suggestHeroName } from './aiService';
import { POWERS } from '../data/options';
import { blendNames, fixFinalLetters, POWER_NAME_THEMES } from './mock/heroTexts';
import { AiError, pictureFailMessage, PictureFailedError, type LiveProvider } from './providers/types';
import { containsHebrew } from './safety';
import { saveSettings } from './storage';

const noKeys = () => {
  vi.stubEnv('VITE_AI_PROVIDER', '');
  vi.stubEnv('VITE_GEMINI_API_KEY', '');
  vi.stubEnv('VITE_OPENAI_API_KEY', '');
};

afterEach(() => vi.unstubAllEnvs());

describe('provider selection', () => {
  it('uses Mock Mode when no API keys exist', () => {
    noKeys();
    expect(activeProvider()).toBe('mock');
    expect(isMockMode()).toBe(true);
  });

  it('picks Gemini / OpenAI by key and respects VITE_AI_PROVIDER', () => {
    noKeys();
    vi.stubEnv('VITE_GEMINI_API_KEY', 'test-key');
    expect(activeProvider()).toBe('gemini');
    vi.stubEnv('VITE_AI_PROVIDER', 'mock');
    expect(activeProvider()).toBe('mock');
    vi.stubEnv('VITE_AI_PROVIDER', 'openai');
    expect(activeProvider()).toBe('mock'); // wanted openai but no openai key
    vi.stubEnv('VITE_OPENAI_API_KEY', 'test-key');
    expect(activeProvider()).toBe('openai');
  });

  it('parent demo-mode switch forces Mock Mode even with keys', () => {
    noKeys();
    vi.stubEnv('VITE_GEMINI_API_KEY', 'test-key');
    saveSettings({ demoMode: true, sounds: true });
    expect(isMockMode()).toBe(true);
  });
});

describe('generateHero – Mock Mode', () => {
  it('produces a complete hero with a valid SVG and an English bible', async () => {
    const hero = await generateHero(kikiDraft({ name: '' }), { mockDelayMs: 0, provider: null });
    expect(hero.name).toBe('תוכי-אייל');
    expect(hero.imageUrl.startsWith('data:image/svg+xml')).toBe(true);
    expect(decodeURIComponent(hero.imageUrl)).toContain('</svg>');
    expect(hero.characterBible.visualSummary).toMatch(/parrot.*deer/);
    expect(containsHebrew(hero.characterBible.visualSummary)).toBe(false);
    expect(hero.description).toContain('תוכי');
    expect(hero.isMock).toBe(true);
  });

  it('is deterministic per variant and changes with a new variant', async () => {
    const a = await generateHero(kikiDraft(), { mockDelayMs: 0, provider: null, variant: 1 });
    const b = await generateHero(kikiDraft(), { mockDelayMs: 0, provider: null, variant: 1 });
    const c = await generateHero(kikiDraft(), { mockDelayMs: 0, provider: null, variant: 2 });
    expect(a.description).toBe(b.description);
    expect(a.imageUrl).toBe(b.imageUrl);
    expect([c.description, c.imageUrl]).not.toEqual([a.description, a.imageUrl]);
  });

  it('softens what the child typed', async () => {
    const hero = await generateHero(kikiDraft({ outfit: ['אקדח'] }), { mockDelayMs: 0, provider: null });
    expect(hero.outfit).toEqual(['רובה מים']);
    expect(softenDraft(kikiDraft({ personality: 'רוצח זומבים' })).personality).not.toContain('רוצח');
  });
});

describe('generateHero – Live Mode', () => {
  const liveJson = JSON.stringify({
    animalsEn: ['parrot', 'deer'],
    powersEn: ['flying', 'laser eyes', 'fire and water'],
    outfitEn: ['goggles', 'sword', 'belt'],
    personalityEn: 'playful trickster',
    descriptionHe: 'קיקי הוא תוכי-אייל שעף מהר!',
    stats: { strength: 3, speed: 5, wisdom: 3, humor: 5 },
  });

  it('uses the provider text + image and sends an English-only prompt', async () => {
    const generateImage = vi.fn<LiveProvider['generateImage']>().mockResolvedValue('data:image/png;base64,AAAA');
    const generateJson = vi.fn<LiveProvider['generateJson']>().mockResolvedValue(liveJson);
    const provider: LiveProvider = { name: 'gemini', canGenerateImages: true, generateJson, generateImage };

    const hero = await generateHero(kikiDraft(), { provider });
    expect(hero.isMock).toBe(false);
    expect(generateJson.mock.calls[0][2]).toEqual({ quality: 'best', thinking: 'low' }); // the stronger text model, low thinking
    expect(hero.description).toBe('קיקי הוא תוכי-אייל שעף מהר!');
    expect(hero.stats.speed).toBe(5);
    expect(hero.imageUrl).toBe('data:image/png;base64,AAAA');
    expect(hero.characterBible.personality).toBe('playful trickster');

    const request = generateImage.mock.calls[0][0];
    expect(containsHebrew(request.prompt)).toBe(false);
    expect(request.prompt).toContain(hero.characterBible.visualSummary);
    expect(request.aspectRatio).toBe('1:1');
  });

  it('uses live text with mock art when live images are switched off (no billing) – no error', async () => {
    const generateImage = vi.fn();
    const provider: LiveProvider = { name: 'gemini', canGenerateImages: false, generateJson: vi.fn().mockResolvedValue(liveJson), generateImage };
    const hero = await generateHero(kikiDraft(), { provider });
    expect(generateImage).not.toHaveBeenCalled();
    expect(hero.description).toBe('קיקי הוא תוכי-אייל שעף מהר!');
    expect(hero.imageUrl.startsWith('data:image/svg+xml')).toBe(true);
    expect(hero.isMock).toBe(false);
  });

  it('a failed live picture is an error – never a demo (emoji) drawing', async () => {
    const provider: LiveProvider = {
      name: 'openai',
      canGenerateImages: true,
      generateJson: vi.fn().mockRejectedValue(new Error('401')),
      generateImage: vi.fn().mockRejectedValue(new AiError('AI request failed (503)', 503)),
    };
    const err = await generateHero(kikiDraft(), { provider }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(PictureFailedError);
    expect((err as PictureFailedError).reason).toBe('busy');
    expect(pictureFailMessage(err)).toContain('לא ירדו קרדיטים');
  });

  it('tells apart the daily limit and an answer without a picture', async () => {
    const failWith = (e: Error) =>
      generateHero(kikiDraft(), {
        provider: { name: 'gemini', canGenerateImages: true, generateJson: vi.fn().mockResolvedValue(liveJson), generateImage: vi.fn().mockRejectedValue(e) },
      }).then(
        () => null,
        (x: unknown) => x as PictureFailedError,
      );
    expect((await failWith(new AiError('AI request failed (429): {"error":"daily picture limit reached"}', 429)))?.reason).toBe('daily-limit');
    expect((await failWith(new AiError('Gemini returned no image')))?.reason).toBe('no-image');
  });

  it('out of credits stays a 402 (the "no credits" notice)', async () => {
    const provider: LiveProvider = {
      name: 'gemini',
      canGenerateImages: true,
      generateJson: vi.fn().mockResolvedValue(liveJson),
      generateImage: vi.fn().mockRejectedValue(new AiError('no credits', 402)),
    };
    await expect(generateHero(kikiDraft(), { provider })).rejects.toMatchObject({ status: 402 });
  });

  it('live picture + failed text: mock texts, but it is a real hero (not a demo)', async () => {
    const provider: LiveProvider = {
      name: 'gemini',
      canGenerateImages: true,
      generateJson: vi.fn().mockRejectedValue(new Error('401')),
      generateImage: vi.fn().mockResolvedValue('data:image/png;base64,T0s='),
    };
    const hero = await generateHero(kikiDraft(), { provider });
    expect(hero.isMock).toBe(false);
    expect(hero.imageUrl.startsWith('data:image/svg+xml')).toBe(false);
    expect(hero.description.length).toBeGreaterThan(10);
    expect(hero.characterBible.visualSummary).toContain('parrot');
  });
});

describe('"הצע לי שם"', () => {
  it('gives many different readable names, each with a whole animal name', () => {
    const draft = kikiDraft();
    const names = Array.from({ length: 30 }, (_, i) => suggestHeroName(draft, i));
    expect(new Set(names).size).toBeGreaterThanOrEqual(26);
    names.forEach((n) => expect(n.includes('תוכי') || n.includes('אייל')).toBe(true));
    names.forEach((n) => expect(n).toBe(n.trim().replace(/\s+/g, ' ')));
  });

  it('every built-in power has its own name words, in Hebrew and English', () => {
    for (const power of POWERS) {
      const theme = POWER_NAME_THEMES[power.labelHe];
      expect(theme, power.labelHe).toBeDefined();
      [theme.el, theme.nick, theme.elEn, theme.nickEn].forEach((words) => expect(words.length).toBeGreaterThan(0));
      [...theme.elEn, ...theme.nickEn].forEach((word) => expect(containsHebrew(word)).toBe(false));
    }
  });

  it('the chosen powers flavor the names (ice → קרח / שלג / הקפוא…), in both languages', () => {
    const draft = kikiDraft({ powers: ['קרח ושלג'] });
    const ice = POWER_NAME_THEMES['קרח ושלג'];
    const he = Array.from({ length: 40 }, (_, i) => suggestHeroName(draft, i, 'he'));
    expect(he.filter((n) => [...ice.el, ...ice.nick].some((w) => n.includes(w))).length).toBeGreaterThanOrEqual(10);
    const en = Array.from({ length: 40 }, (_, i) => suggestHeroName(draft, i, 'en'));
    expect(en.filter((n) => [...ice.elEn, ...ice.nickEn].some((w) => n.includes(w))).length).toBeGreaterThanOrEqual(10);
    en.forEach((n) => expect(containsHebrew(n)).toBe(false));
  });

  it('powers it does not know (the child\'s own words) change nothing', () => {
    const plain = kikiDraft({ powers: [] });
    const own = kikiDraft({ powers: ['עושה פיצות'] });
    expect(Array.from({ length: 10 }, (_, i) => suggestHeroName(own, i))).toEqual(Array.from({ length: 10 }, (_, i) => suggestHeroName(plain, i)));
  });
});

describe('hebrew name helpers', () => {
  it('fixes final letters', () => {
    expect(fixFinalLetters('שלומ')).toBe('שלום');
    expect(fixFinalLetters('ךלב')).toBe('כלב');
  });

  it('blends two animal names', () => {
    expect(blendNames('תוכי', 'אייל')).toBe('תויל');
  });
});
