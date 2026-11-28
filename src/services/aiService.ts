import type { Hero, HeroDraft } from '../types/hero';
import { enhanceHero, type HeroEnhancement } from './heroEnhancer';
import { compressImage } from './imageUtils';
import { heroArtInput } from './mock/heroArt';
import { renderHeroImage } from './mock/heroImage';
import { defaultHeroName, mockDescription, mockStats, suggestName } from './mock/heroTexts';
import { buildCharacterBible, buildHeroImagePrompt } from './promptBuilder';
import { createGeminiProvider } from './providers/gemini';
import { createOpenAiProvider } from './providers/openai';
import type { LiveProvider } from './providers/types';
import { hashString, newId } from './random';
import { softenList, softenText } from './safety';
import { loadSettings } from './storage';

/**
 * Public AI API used by components.
 * Live Mode (Gemini / OpenAI) when keys exist and demo mode is off; otherwise Mock Mode.
 * Live failures fall back step-by-step to Mock output, so the app never breaks.
 */

export type AiProvider = 'gemini' | 'openai' | 'mock';

/** The safe server endpoint of the published site (api/gemini.ts). */
export const PROXY_URL = '/api/gemini';

/**
 * Published site: VITE_AI_PROVIDER=proxy. The browser has NO key – Gemini calls go through our server,
 * unlocked by the family code the parents enter in the settings.
 */
export function isProxyMode(): boolean {
  return import.meta.env.VITE_AI_PROVIDER === 'proxy';
}

export function activeProvider(): AiProvider {
  const env = import.meta.env;
  const settings = loadSettings();
  if (settings.demoMode) return 'mock';
  if (isProxyMode()) return settings.familyCode.trim() ? 'gemini' : 'mock';
  const wanted = env.VITE_AI_PROVIDER;
  if (wanted === 'mock') return 'mock';
  if (wanted === 'gemini') return env.VITE_GEMINI_API_KEY ? 'gemini' : 'mock';
  if (wanted === 'openai') return env.VITE_OPENAI_API_KEY ? 'openai' : 'mock';
  if (env.VITE_GEMINI_API_KEY) return 'gemini';
  if (env.VITE_OPENAI_API_KEY) return 'openai';
  return 'mock';
}

export function isMockMode(): boolean {
  return activeProvider() === 'mock';
}

/** True when keys are configured (used by parent settings to explain what the toggle does). */
export function hasApiKeys(): boolean {
  return isProxyMode() || Boolean(import.meta.env.VITE_GEMINI_API_KEY || import.meta.env.VITE_OPENAI_API_KEY);
}

export interface FamilyCodeCheck {
  /** The server has AI configured. */
  ai: boolean;
  /** The code is right. */
  codeOk: boolean;
}

/** Asks the safe server whether this family code unlocks AI (free – no model call). */
export async function checkFamilyCode(code: string): Promise<FamilyCodeCheck> {
  const res = await fetch(PROXY_URL, { headers: { 'x-family-code': code.trim() } });
  if (!res.ok) throw new Error(`status ${res.status}`);
  const data = (await res.json()) as Partial<FamilyCodeCheck>;
  return { ai: Boolean(data.ai), codeOk: Boolean(data.codeOk) };
}

/**
 * Read-aloud voice: Gemini TTS whenever a Gemini key exists – also in demo mode, because the
 * device voice usually can't speak Hebrew (Windows has none by default) and speech is cheap.
 */
export function getSpeechProvider(): LiveProvider | null {
  const live = getLiveProvider();
  if (live?.generateSpeech) return live;
  const env = import.meta.env;
  const proxyReady = isProxyMode() && Boolean(loadSettings().familyCode.trim());
  if (!env.VITE_GEMINI_API_KEY && !proxyReady) return null;
  const gemini = geminiFromEnv();
  return gemini.generateSpeech ? gemini : null;
}

function geminiFromEnv(): LiveProvider {
  const env = import.meta.env;
  const proxy = isProxyMode();
  return createGeminiProvider({
    apiKey: proxy ? '' : (env.VITE_GEMINI_API_KEY ?? ''),
    ...(proxy ? { proxyUrl: PROXY_URL, familyCode: loadSettings().familyCode.trim() } : {}),
    textModel: env.VITE_GEMINI_TEXT_MODEL || 'gemini-3.5-flash-lite',
    textFallbackModel: env.VITE_GEMINI_TEXT_FALLBACK_MODEL ?? 'gemini-3.8-flash',
    // An explicitly empty value disables live images (free tier has no image quota) → mock art.
    imageModel: env.VITE_GEMINI_IMAGE_MODEL ?? 'gemini-3.1-flash-image',
    // Empty disables the AI voice → device speechSynthesis.
    ttsModel: env.VITE_GEMINI_TTS_MODEL ?? 'gemini-3.8-flash-lite-tts',
    // An explicitly empty value disables live video (e.g. no billing) → client-side fallback movie.
    videoModel: env.VITE_GEMINI_VIDEO_MODEL ?? 'veo-3.0-generate-001',
  });
}

export function getLiveProvider(): LiveProvider | null {
  const env = import.meta.env;
  switch (activeProvider()) {
    case 'gemini':
      return geminiFromEnv();
    case 'openai':
      return createOpenAiProvider({
        apiKey: env.VITE_OPENAI_API_KEY ?? '',
        textModel: env.VITE_OPENAI_TEXT_MODEL || 'gpt-4o-mini',
        imageModel: env.VITE_OPENAI_IMAGE_MODEL ?? 'gpt-image-1',
      });
    default:
      return null;
  }
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Stable seed for a draft + variant, so "צור מחדש" changes the result but reloads don't. */
export function draftSeed(draft: HeroDraft, variant: number): number {
  return hashString(JSON.stringify([draft.animals.map((a) => a.nameHe), draft.name, draft.powers, draft.outfit, variant]));
}

/** Kid-safety pass over everything the child typed. */
export function softenDraft(draft: HeroDraft): HeroDraft {
  return {
    ...draft,
    animals: [
      { ...draft.animals[0], nameHe: softenText(draft.animals[0].nameHe) },
      { ...draft.animals[1], nameHe: softenText(draft.animals[1].nameHe) },
    ],
    name: softenText(draft.name),
    powers: softenList(draft.powers),
    outfit: softenList(draft.outfit),
    personality: draft.personality ? softenText(draft.personality) : undefined,
  };
}

function mockImage(draft: HeroDraft, seed: number): string {
  return renderHeroImage(heroArtInput(draft, seed));
}

export interface GenerateHeroOptions {
  /** Keep the same id when regenerating an existing hero. */
  id?: string;
  variant?: number;
  /** Artificial delay so the fun loading animation is visible in Mock Mode. */
  mockDelayMs?: number;
  /** Override the provider (tests). `null` forces Mock Mode. Defaults to the configured provider. */
  provider?: LiveProvider | null;
}

export async function generateHero(rawDraft: HeroDraft, options: GenerateHeroOptions = {}): Promise<Hero> {
  const variant = options.variant ?? 0;
  const softened = softenDraft(rawDraft);
  const seed = draftSeed(softened, variant);
  const draft: HeroDraft = { ...softened, name: softened.name.trim() || defaultHeroName(softened.animals) };
  const provider = options.provider === undefined ? getLiveProvider() : options.provider;

  let enhancement: HeroEnhancement = {};
  let imageUrl: string | null = null;
  let usedMock = !provider;

  if (provider) {
    try {
      enhancement = await enhanceHero(provider, draft);
    } catch {
      usedMock = true;
    }
  } else {
    await wait(options.mockDelayMs ?? 2400);
  }

  const characterBible = buildCharacterBible(draft, enhancement);

  if (provider?.canGenerateImages) {
    try {
      const raw = await provider.generateImage({
        prompt: buildHeroImagePrompt(characterBible),
        negativePrompt: characterBible.negativePrompt,
        aspectRatio: '1:1',
      });
      imageUrl = await compressImage(raw);
    } catch {
      usedMock = true;
    }
  }

  const now = new Date().toISOString();
  return {
    ...draft,
    id: options.id ?? newId(),
    description: enhancement.descriptionHe ?? mockDescription(draft, seed),
    stats: enhancement.stats ?? mockStats(draft, seed),
    imageUrl: imageUrl ?? mockImage(draft, seed),
    characterBible,
    variant,
    isMock: usedMock || !enhancement.descriptionHe,
    createdAt: now,
    updatedAt: now,
  };
}

export function suggestHeroName(draft: HeroDraft, attempt: number): string {
  return suggestName(draft.animals, hashString(`${draft.animals[0].nameHe}|${draft.animals[1].nameHe}|${attempt}`));
}
