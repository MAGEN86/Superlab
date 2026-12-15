import type { StoryTone } from '../types/hero';
import { getSpeechProvider } from './aiService';
import type { LiveProvider } from './providers/types';
import { appConfig } from './appConfig';
import { loadSpeech, saveSpeech, speechKey } from './storage';

/**
 * AI read-aloud ("הקרא לי") via Gemini TTS, with an in-memory cache so re-reading a page is free.
 * Returns null when no AI voice is available → the hook uses the device voice instead.
 *
 * Pronunciation: Hebrew without vowels is ambiguous (סֵפֶר / סַפָּר), so every page first gets full niqqud from
 * one small text call (`addNiqqud`). New Hebrew books already carry their niqqud (`addNiqqudToPages`, shown to the
 * child too) – such text goes to the voice as it is, with no second call. The title and the end page are pointed with
 * the book too (`Story.speech`, read-aloud only); an old book keeps what it was pointed on its
 * first reading (`onNiqqudAdded` → storage `addStorySpeech`) – so reading a book never asks for text twice. If the AI changed any letter, failed or was
 * slow, the plain text is read as before.
 */

/**
 * No delivery-style instruction is sent: tests showed Gemini TTS sometimes reads an English
 * "Say …:" instruction aloud (in English) before the Hebrew text. Plain text is always read correctly.
 */

/** Tell the voice the language, so it keeps one accent on every page (it guesses otherwise): Hebrew books → he-IL. */
export const SPEECH_LANGUAGE = 'he-IL';
export const SPEECH_LANGUAGE_EN = 'en-US';

/** Hebrew letters → a Hebrew book page; anything else (books made in the English app) → English. */
export const speechLanguage = (text: string): string => (/[\u0590-\u05FF]/.test(text) ? SPEECH_LANGUAGE : SPEECH_LANGUAGE_EN);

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

/**
 * Same text, with niqqud added? Pointed Hebrew is written in "ktiv haser": the reading letters ו / י of plain
 * spelling drop out (אייל → אַיִל, לייזר → לֵיזֶר, שמיים → שָׁמַיִם) – that is allowed, and only that. Any other changed,
 * added or missing letter = the AI touched the story → read the plain text.
 * (Measured Dec 2026: an exact-letters check threw away 14 of 15 real pages.)
 */
export function isSameTextWithNiqqud(original: string, vocalized: string): boolean {
  if (vocalized === original || !HAS_NIQQUD.test(vocalized)) return false;
  const from = lettersOf(original);
  const to = lettersOf(vocalized);
  let j = 0;
  for (const letter of from) {
    if (j < to.length && letter === to[j]) j++;
    else if (letter !== 'ו' && letter !== 'י') return false;
  }
  return j === to.length;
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
      // The stronger text model: niqqud quality is the whole point. Low temperature = one exact reading. Low thinking:
      // niqqud is mechanical – it keeps the quality and takes ~3 s instead of often more than the 12 s timeout.
      provider.generateJson(NIQQUD_INSTRUCTIONS, text, { quality: 'best', temperature: 0.1, thinking: 'low' }),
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

/** How many pages get their niqqud at the same time (keeps well under the server's per-minute limit). */
const NIQQUD_PARALLEL = 4;

/**
 * Niqqud for a whole book's pages, shown on the page and read by the voice. A few pages at a time; a page that
 * failed, was slow or came back with changed letters keeps its plain text (never throws).
 */
export async function addNiqqudToPages(texts: readonly string[], provider: LiveProvider, timeoutMs = NIQQUD_TIMEOUT_MS): Promise<string[]> {
  const out = [...texts];
  let next = 0;
  const worker = async () => {
    while (next < texts.length) {
      const i = next++;
      out[i] = await addNiqqud(texts[i], provider, timeoutMs);
      if (out[i] !== texts[i]) niqqudCache.set(texts[i], out[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(NIQQUD_PARALLEL, texts.length) }, worker));
  return out;
}

export function clearSpeechCache(): void {
  cache.forEach((p) => p.then((url) => URL.revokeObjectURL?.(url)).catch(() => {}));
  cache.clear();
  niqqudCache.clear();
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

  // The books' voice = the owner's pick on the admin page (default Erinome, chosen by ear).
  const voice = options.voice ?? appConfig().voices.story;
  const key = `${voice}|${text}`;

  let pending = cache.get(key);
  if (!pending) {
    const generate = provider.generateSpeech.bind(provider);
    const saved = speechKey(voice, text);
    pending = (async () => {
      // Read before on this device? Free, instant, no AI call at all.
      const kept = await loadSpeech(saved);
      if (kept) return URL.createObjectURL(kept);
      const spoken = await niqqudOnce(text, provider);
      const request = { text: spoken, voice, languageCode: speechLanguage(text) };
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

/** Niqqud already added this session: a page retried after a busy voice does not pay for (or wait on) it again. */
const niqqudCache = new Map<string, string>();

async function niqqudOnce(text: string, provider: LiveProvider): Promise<string> {
  if (HAS_NIQQUD.test(text)) return text; // a book page that already carries its niqqud
  const known = niqqudCache.get(text);
  if (known) return known;
  const spoken = await addNiqqud(text, provider);
  if (spoken !== text) {
    niqqudCache.set(text, spoken); // the plain fallback is not kept – next time may work
    niqqudListeners.forEach((listener) => listener(text, spoken));
  }
  return spoken;
}

/**
 * A book's saved niqqud (`Story.speech`: plain read-aloud text → the same text with niqqud) → the read-aloud uses
 * it with no text call. Only entries that really are the same text with niqqud are taken.
 */
export function primeNiqqud(speech: Readonly<Record<string, string>> | undefined): void {
  for (const [plain, pointed] of Object.entries(speech ?? {})) {
    if (isSameTextWithNiqqud(plain, pointed)) niqqudCache.set(plain, pointed);
  }
}

const niqqudListeners = new Set<(plain: string, pointed: string) => void>();

/** Hears every niqqud the read-aloud had to ask the AI for (an old book keeps it, so it is asked only once). */
export function onNiqqudAdded(listener: (plain: string, pointed: string) => void): () => void {
  niqqudListeners.add(listener);
  return () => {
    niqqudListeners.delete(listener);
  };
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
 * `isCancelled` stops the queue (e.g. the book was closed). A failed page is tried again a little later (twice at
 * most); after that it loads on tap.
 */
export async function prefetchAllSpeech(
  texts: readonly string[],
  options: SpeechOptions = {},
  isCancelled: () => boolean = () => false,
  pace: SpeechPace = {},
): Promise<void> {
  if (!liveSpeechAvailable(options.provider === undefined ? undefined : options.provider)) return;
  const waitWhile = async (until: () => boolean) => {
    while (!isCancelled() && !until()) await new Promise((r) => setTimeout(r, PACE_POLL_MS));
  };
  const retryWaitMs = pace.retryWaitMs ?? BUSY_RETRY_WAIT_MS;
  for (const [i, text] of texts.entries()) {
    if (isCancelled()) return;
    const started = Date.now();
    let ok = true;
    if (text) {
      // The voice service allows only a few recordings a minute: when it is busy, wait and try the page again
      // (instead of skipping it) – a page skipped here would make the child wait on "הקרא לי" later.
      for (let attempt = 0; ; attempt++) {
        ok = await synthesizeSpeech(text, options).then(
          () => true,
          () => false,
        );
        if (ok || attempt >= BUSY_RETRIES || isCancelled()) break;
        const failedAt = Date.now();
        await waitWhile(() => Date.now() - failedAt >= retryWaitMs);
      }
    }
    pace.onPage?.(i + 1, texts.length, ok);
    // Slow pace (e.g. while the book's pictures are still drawn): wait, but go on at once when the gap drops to 0.
    if (i < texts.length - 1) await waitWhile(() => Date.now() - started >= (pace.gapMs?.() ?? 0));
  }
}

const PACE_POLL_MS = 200;
/** A busy voice service: wait this long, then try the same page again (at most BUSY_RETRIES more times). */
const BUSY_RETRY_WAIT_MS = 20_000;
const BUSY_RETRIES = 2;

export interface SpeechPace {
  /** Least time between the start of one page and the next (asked again while waiting; 0 = no wait). */
  gapMs?: () => number;
  /** A page is ready (`ok`), or failed even after the retries (it then loads on tap). */
  onPage?: (done: number, total: number, ok: boolean) => void;
  /** Wait before trying a failed page again (tests; default 20 s). */
  retryWaitMs?: number;
}

/** Prepare the next page's voice in the background so it starts instantly. Errors are ignored. */
export function prefetchSpeech(text: string, options: SpeechOptions = {}): void {
  if (!text || !liveSpeechAvailable(options.provider === undefined ? undefined : options.provider)) return;
  synthesizeSpeech(text, options).catch(() => {});
}
