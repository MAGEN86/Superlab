import { getLang, type Lang } from '../i18n';
import type { Hero, HeroDraft, HeroScene } from '../types/hero';
import { enhanceHero, type HeroEnhancement } from './heroEnhancer';
import { compressImage } from './imageUtils';
import { heroArtInput } from './mock/heroArt';
import { renderHeroImage } from './mock/heroImage';
import { defaultHeroName, mockDescription, mockStats, suggestName } from './mock/heroTexts';
import { pickHeroScene } from './heroScene';
import { buildCharacterBible, buildHeroImagePrompt } from './promptBuilder';
import { createGeminiProvider } from './providers/gemini';
import { createOpenAiProvider } from './providers/openai';
import { AiError, isOutOfCredits, PictureFailedError, pictureFailReason, type LiveProvider } from './providers/types';
import { hashString, newId } from './random';
import { softenList, softenText } from './safety';
import { accountsEnabled, currentAccessToken, LAB_API } from './auth';
import { loadHeroes, loadSettings } from './storage';

/**
 * Public AI API used by components.
 * Live Mode (Gemini / OpenAI) when keys exist and demo mode is off; otherwise Mock Mode.
 * Live TEXT failures fall back to Mock texts; a failed live PICTURE throws PictureFailedError (the child never gets a
 * demo emoji drawing instead of the AI picture – and the server refunds the picture's credits).
 */

export type AiProvider = 'gemini' | 'openai' | 'mock';

/** Gemini calls of the published site go through the lab server (api/lab.ts), which holds the key. */
export const PROXY_URL = `${LAB_API}?action=generate`;

/**
 * Published site: VITE_AI_PROVIDER=proxy. The browser has NO key – Gemini calls go through our server
 * with the signed-in (and approved) user's session token.
 */
export function isProxyMode(): boolean {
  return import.meta.env.VITE_AI_PROVIDER === 'proxy';
}

export function activeProvider(): AiProvider {
  const env = import.meta.env;
  const settings = loadSettings();
  if (settings.demoMode) return 'mock';
  // Accounts not set up yet → the server is in open mode (live for everyone); otherwise only signed-in users.
  if (isProxyMode()) return !accountsEnabled() || currentAccessToken() ? 'gemini' : 'mock';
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

/**
 * Read-aloud voice: Gemini TTS whenever a Gemini key exists – also in demo mode, because the
 * device voice usually can't speak Hebrew (Windows has none by default) and speech is cheap.
 */
export function getSpeechProvider(): LiveProvider | null {
  const live = getLiveProvider();
  if (live?.generateSpeech) return live;
  const env = import.meta.env;
  const proxyReady = isProxyMode() && (!accountsEnabled() || Boolean(currentAccessToken()));
  if (!env.VITE_GEMINI_API_KEY && !proxyReady) return null;
  const gemini = geminiFromEnv();
  return gemini.generateSpeech ? gemini : null;
}

function geminiFromEnv(): LiveProvider {
  const env = import.meta.env;
  const proxy = isProxyMode();
  return createGeminiProvider({
    apiKey: proxy ? '' : (env.VITE_GEMINI_API_KEY ?? ''),
    ...(proxy ? { proxyUrl: PROXY_URL, authToken: currentAccessToken() } : {}),
    textModel: env.VITE_GEMINI_TEXT_MODEL || 'gemini-3.5-flash-lite',
    textFallbackModel: env.VITE_GEMINI_TEXT_FALLBACK_MODEL ?? 'gemini-3.8-flash',
    // An explicitly empty value disables live images (free tier has no image quota) → mock art.
    imageModel: env.VITE_GEMINI_IMAGE_MODEL ?? 'gemini-nano-banana-3',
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
  /** The hero's language (its bio and default name). Defaults to the app language. */
  lang?: Lang;
  /** The picture's key (services/pendingWork.ts): the server draws and charges it once, asking again returns it free. */
  pictureKey?: string;
}

/** The moments of the user's latest AI heroes – a new picture doesn't repeat their pose / camera. */
function recentScenes(): HeroScene[] {
  return loadHeroes()
    .filter((h) => h.scene)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 6)
    .map((h) => h.scene as HeroScene);
}

export async function generateHero(rawDraft: HeroDraft, options: GenerateHeroOptions = {}): Promise<Hero> {
  const variant = options.variant ?? 0;
  const softened = softenDraft(rawDraft);
  const seed = draftSeed(softened, variant);
  const lang = options.lang ?? getLang();
  const draft: HeroDraft = { ...softened, name: softened.name.trim() || defaultHeroName(softened.animals, lang) };
  const provider = options.provider === undefined ? getLiveProvider() : options.provider;

  let enhancement: HeroEnhancement = {};
  let imageUrl: string | null = null;
  let scene: HeroScene | undefined;
  // Demo hero = no live provider (or live pictures switched off and the text fell back too). A real picture never is.
  const usedMock = !provider;

  if (provider) {
    try {
      enhancement = await enhanceHero(provider, draft, lang);
    } catch {
      // the mock description / stats below
    }
  } else {
    await wait(options.mockDelayMs ?? 2400);
  }

  const characterBible = buildCharacterBible(draft, enhancement);

  if (provider?.canGenerateImages) {
    try {
      const request = {
        // A different moment for every hero (pose / camera / setting that fit it); "new drawing" = a new variant = a new moment.
        prompt: buildHeroImagePrompt(characterBible, (scene = pickHeroScene(draft, seed, recentScenes()))),
        negativePrompt: characterBible.negativePrompt,
        aspectRatio: '1:1' as const,
        key: options.pictureKey,
      };
      let raw: string;
      try {
        raw = await provider.generateImage(request);
      } catch (err) {
        // The connection dropped (e.g. the app was in the background): ask once more with the same key – a picture the
        // server finished meanwhile comes back free.
        if (!options.pictureKey || !(err instanceof AiError) || err.status !== undefined) throw err;
        await wait(1500);
        raw = await provider.generateImage(request);
      }
      imageUrl = await compressImage(raw);
    } catch (err) {
      if (isOutOfCredits(err)) throw err;
      throw new PictureFailedError(pictureFailReason(err), err);
    }
  }

  const now = new Date().toISOString();
  return {
    ...draft,
    id: options.id ?? newId(),
    description: enhancement.description ?? mockDescription(draft, seed, lang),
    lang,
    stats: enhancement.stats ?? mockStats(draft, seed),
    imageUrl: imageUrl ?? mockImage(draft, seed),
    characterBible,
    variant,
    isMock: usedMock || (!imageUrl && !enhancement.description),
    ...(imageUrl && scene ? { scene } : {}),
    createdAt: now,
    updatedAt: now,
  };
}

export function suggestHeroName(draft: HeroDraft, attempt: number, lang: Lang = getLang()): string {
  return suggestName(draft.animals, hashString(`${draft.animals[0].nameHe}|${draft.animals[1].nameHe}|${attempt}`), lang, draft.powers);
}
