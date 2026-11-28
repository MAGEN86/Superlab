import type { StoryTone } from '../types/hero';
import { getLiveProvider } from './aiService';
import type { LiveProvider } from './providers/types';
import { DEFAULT_TTS_VOICE, loadSettings } from './storage';

/**
 * AI read-aloud ("הקרא לי") via Gemini TTS, with an in-memory cache so re-reading a page is free.
 * Returns null when no AI voice is available → the hook uses the device voice instead.
 */

/** Delivery styles per story tone. Format "Say …" is verified not to be read aloud. */
export const SPEECH_STYLES: Record<StoryTone | 'default', string> = {
  default: 'Say warmly and clearly, like a friendly storyteller for young children',
  funny: 'Say cheerfully and playfully, like a funny, energetic storyteller for young children',
  adventurous: 'Say with excitement and wonder, like a heroic adventure storyteller for young children',
  bedtime: 'Say softly, slowly and calmly, like a soothing bedtime storyteller, almost whispering',
};

/** Voices offered to parents (Gemini prebuilt voices). */
export const VOICES: readonly { id: string; labelHe: string; emoji: string }[] = [
  { id: 'Kore', labelHe: 'קורה – ברור ויציב', emoji: '🎙️' },
  { id: 'Puck', labelHe: 'פאק – שמח ונמרץ', emoji: '🤩' },
  { id: 'Aoede', labelHe: 'איאודה – קליל ואוורירי', emoji: '🌬️' },
  { id: 'Leda', labelHe: 'לדה – צעיר', emoji: '🧒' },
  { id: 'Sulafat', labelHe: 'סולפת – חם', emoji: '☀️' },
  { id: 'Achird', labelHe: 'אכירד – חברותי', emoji: '🤗' },
];

const cache = new Map<string, Promise<string>>();

export function clearSpeechCache(): void {
  cache.forEach((p) => p.then((url) => URL.revokeObjectURL?.(url)).catch(() => {}));
  cache.clear();
}

export interface SpeechOptions {
  tone?: StoryTone;
  voice?: string;
  /** Override the provider (tests). `null` = no AI voice. */
  provider?: LiveProvider | null;
}

export function liveSpeechAvailable(provider: LiveProvider | null = getLiveProvider()): boolean {
  return Boolean(provider?.generateSpeech);
}

export async function synthesizeSpeech(text: string, options: SpeechOptions = {}): Promise<string | null> {
  const provider = options.provider === undefined ? getLiveProvider() : options.provider;
  if (!provider?.generateSpeech) return null;

  const voice = options.voice ?? loadSettings().ttsVoice ?? DEFAULT_TTS_VOICE;
  const style = SPEECH_STYLES[options.tone ?? 'default'];
  const key = `${voice}|${style}|${text}`;

  let pending = cache.get(key);
  if (!pending) {
    pending = provider.generateSpeech({ text, voice, style });
    cache.set(key, pending);
    // Failed requests must not stay cached.
    pending.catch(() => cache.delete(key));
  }
  return pending;
}
