import type { StoryTone } from '../types/hero';
import { getSpeechProvider } from './aiService';
import type { LiveProvider } from './providers/types';
import { DEFAULT_TTS_VOICE, loadSettings, loadSpeech, saveSpeech, speechKey } from './storage';

/**
 * AI read-aloud ("הקרא לי") via Gemini TTS, with an in-memory cache so re-reading a page is free.
 * Returns null when no AI voice is available → the hook uses the device voice instead.
 *
 * Pronunciation: Hebrew without vowels is ambiguous (סֵפֶר / סַפָּר), so every page first gets full niqqud from
 * one small text call (`addNiqqud`). The child still sees the plain text – only the voice gets the vowels.
 * If the AI changed any letter, failed or was slow, the plain text is read as before.
 */

/**
 * No delivery-style instruction is sent: tests showed Gemini TTS sometimes reads an English
 * "Say …:" instruction aloud (in English) before the Hebrew text. Plain text is always read correctly.
 */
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
const RETRY_MS = 1200;
/** A child is waiting – if the niqqud step is slower than this, read the plain text. */
export const NIQQUD_TIMEOUT_MS = 12_000;

const NIQQUD_INSTRUCTIONS = [
  "You add full Hebrew niqqud (vowel points, dagesh, shin/sin dots) to children's story text so a text-to-speech voice pronounces every word correctly.",
  'Rules: keep every letter, word, space, punctuation mark and line break exactly as given – only ADD niqqud marks.',
  "Do not translate, fix, shorten or add words. Use the most natural reading for a children's story in modern Israeli Hebrew.",
  'Return JSON only: {"text": "<the same text with full niqqud>"}',
].join('\n');

/** Hebrew vowel points, cantillation and dots (U+0591–U+05C7). */
const NIQQUD_MARKS = /[֑-ׇ]/g;
const HAS_NIQQUD = /[֑-ׇ]/;
/** The text's letters only – to check the AI added marks and changed nothing else. */
const lettersOf = (text: string) => text.replace(NIQQUD_MARKS, '').replace(/[^\p{L}\p{N}]/gu, '');

/** Same text, with niqqud added (no letter changed)? */
export function isSameTextWithNiqqud(original: string, vocalized: string): boolean {
  return vocalized !== original && HAS_NIQQUD.test(vocalized) && lettersOf(vocalized) === lettersOf(original);
}

/**
 * Adds niqqud with the provider's text model. Never throws: returns the original text on any problem
 * (no Hebrew, bad JSON, changed letters, too slow).
 */
export async function addNiqqud(text: string, provider: LiveProvider, timeoutMs = NIQQUD_TIMEOUT_MS): Promise<string> {
  if (!/[א-ת]/.test(text)) return text;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const raw = await Promise.race([
      // The stronger text model: niqqud quality is the whole point. Low temperature = one exact reading.
      provider.generateJson(NIQQUD_INSTRUCTIONS, text, { quality: 'best', temperature: 0.1 }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('niqqud timeout')), timeoutMs);
      }),
    ]);
    const parsed = JSON.parse(raw) as { text?: unknown };
    const vocalized = typeof parsed.text === 'string' ? parsed.text.trim() : '';
    return isSameTextWithNiqqud(text, vocalized) ? vocalized : text;
  } catch {
    return text;
  } finally {
    clearTimeout(timer);
  }
}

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

export function liveSpeechAvailable(provider: LiveProvider | null = getSpeechProvider()): boolean {
  return Boolean(provider?.generateSpeech);
}

export async function synthesizeSpeech(text: string, options: SpeechOptions = {}): Promise<string | null> {
  const provider = options.provider === undefined ? getSpeechProvider() : options.provider;
  if (!provider?.generateSpeech) return null;

  const voice = options.voice ?? loadSettings().ttsVoice ?? DEFAULT_TTS_VOICE;
  const key = `${voice}|${text}`;

  let pending = cache.get(key);
  if (!pending) {
    const generate = provider.generateSpeech.bind(provider);
    const saved = speechKey(voice, text);
    pending = (async () => {
      // Read before on this device? Free, instant, no AI call at all.
      const kept = await loadSpeech(saved);
      if (kept) return URL.createObjectURL(kept);
      const spoken = await addNiqqud(text, provider);
      const request = { text: spoken, voice };
      // One quiet retry: a single busy/slow moment should not cost the child the Hebrew voice.
      const url = await generate(request).catch(() => new Promise<string>((resolve) => setTimeout(resolve, RETRY_MS)).then(() => generate(request)));
      void keepRecording(saved, url);
      return url;
    })();
    cache.set(key, pending);
    // Failed requests must not stay cached.
    pending.catch(() => cache.delete(key));
  }
  return pending;
}

/** Saves the new recording on this device (best effort). */
async function keepRecording(key: string, url: string): Promise<void> {
  try {
    const res = await fetch(url);
    if (res.ok) await saveSpeech(key, await res.blob());
  } catch {
    // not saved → this page is read by the AI again next time
  }
}

/**
 * Prepares the voice of EVERY page of a book in the background, one page after another (in reading order, so
 * the first pages are ready first; one at a time keeps well under the server's per-minute limit). Pages read
 * before on this device come from the saved recordings for free. A tap meanwhile reuses the same request.
 * `isCancelled` stops the queue (e.g. the book was closed). Errors are ignored – that page loads on tap.
 */
export async function prefetchAllSpeech(texts: readonly string[], options: SpeechOptions = {}, isCancelled: () => boolean = () => false): Promise<void> {
  if (!liveSpeechAvailable(options.provider === undefined ? undefined : options.provider)) return;
  for (const text of texts) {
    if (isCancelled()) return;
    if (!text) continue;
    await synthesizeSpeech(text, options).catch(() => {});
  }
}

/** Prepare the next page's voice in the background so it starts instantly. Errors are ignored. */
export function prefetchSpeech(text: string, options: SpeechOptions = {}): void {
  if (!text || !liveSpeechAvailable(options.provider === undefined ? undefined : options.provider)) return;
  synthesizeSpeech(text, options).catch(() => {});
}
