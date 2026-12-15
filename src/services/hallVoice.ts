import { HALL_QUESTIONS, HALL_QUESTION_SPEECH_HE, type HallQuestionId } from '../data/hallQuestions';
import { getLang, translate, type Lang, type MessageKey } from '../i18n';
import { getSpeechProvider } from './aiService';
import { adminApi, appConfig } from './appConfig';
import { accountsEnabled, LAB_API } from './auth';
import { pcmToWav } from './providers/gemini';
import { speechLanguage, synthesizeSpeech } from './speechService';
import { loadSettings } from './storage';

/**
 * 🦉 פרופסור ינשופי reads the battle question the moment a duel shows.
 *
 * The 17 questions × 2 languages are recorded ONCE, on the admin page, in the voice the owner picked
 * (`config.voices.questions`), and kept on the server (table `hall_voices`): every child plays the same ready file –
 * no AI call, no waiting, nothing from Google's small voice quota. The address carries the voice + a fingerprint of the
 * read text, so a new voice or wording is simply a new file (and an old one is never played for new words).
 * Hebrew is read WITH niqqud (data/hallQuestions HALL_QUESTION_SPEECH_HE) – shown without it.
 * Local development without accounts: the device records them itself (speechService, kept in IndexedDB).
 */

const LANGS: readonly Lang[] = ['he', 'en'];

/** The words the professor reads (Hebrew with niqqud). */
export function questionSpeechText(id: HallQuestionId, lang: Lang): string {
  return lang === 'he' ? HALL_QUESTION_SPEECH_HE[id] : translate('en', `duel.q.${id}` as MessageKey);
}

/** A short fingerprint of a text (FNV-1a) – part of a recording's version. */
export function textPrint(text: string): string {
  let h = 0x811c9dc5;
  for (const ch of text) {
    h ^= ch.codePointAt(0) ?? 0;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

/** Which recording belongs to this voice + words. */
export const questionVersion = (voice: string, id: HallQuestionId, lang: Lang): string => `${voice}.${textPrint(questionSpeechText(id, lang))}`;

const questionUrl = (id: HallQuestionId, lang: Lang, voice = appConfig().voices.questions) =>
  `${LAB_API}?action=hall-voice&lang=${lang}&q=${id}&v=${encodeURIComponent(questionVersion(voice, id, lang))}`;

/* ---------- playing ---------- */

let player: HTMLAudioElement | null = null;
const audio = () => (player ??= typeof Audio === 'undefined' ? null : new Audio());
let silent = '';
/** play() that never throws (old browsers / tests return nothing; a blocked play rejects). */
const tryPlay = (el: HTMLAudioElement): Promise<void> => {
  try {
    return Promise.resolve(el.play()).catch(() => Promise.reject(new Error('blocked')));
  } catch {
    return Promise.reject(new Error('no audio'));
  }
};

/**
 * Call inside a tap (the duel button, "the next duel"): phones (iPhone) only let a page play sound that a tap started,
 * and the question arrives a moment after the tap – so the tap "opens" the one player with a whisper of silence.
 */
export function unlockHallVoice(): void {
  const el = audio();
  if (!el || !loadSettings().sounds) return;
  if (!silent) silent = URL.createObjectURL(new Blob([pcmToWav(new Uint8Array(480), 24000)], { type: 'audio/wav' }));
  if (!el.paused) return;
  el.src = silent;
  tryPlay(el).catch(() => {});
}

let speaking = 0;
const speakingListeners = new Set<(on: boolean) => void>();
const setSpeaking = (on: boolean, turn: number) => {
  if (turn !== speaking) return;
  speakingListeners.forEach((l) => l(on));
};
/** The owl moves while he speaks. */
export function onQuestionSpeaking(listener: (on: boolean) => void): () => void {
  speakingListeners.add(listener);
  return () => speakingListeners.delete(listener);
}

/** פרופסור ינשופי reads the question (quietly nothing when sounds are off or no recording is ready). */
export async function playQuestion(id: HallQuestionId, lang: Lang = getLang()): Promise<void> {
  const el = audio();
  const turn = ++speaking;
  if (!el || !loadSettings().sounds) return;
  el.pause();
  let src = questionUrl(id, lang);
  if (!accountsEnabled()) {
    // Local development: this device records the question (once – kept in IndexedDB).
    const made = await synthesizeSpeech(questionSpeechText(id, lang), { voice: appConfig().voices.questions }).catch(() => null);
    if (!made || turn !== speaking) return;
    src = made;
  }
  el.src = src;
  el.onplaying = () => setSpeaking(true, turn);
  el.onended = el.onpause = el.onerror = () => setSpeaking(false, turn);
  await tryPlay(el).catch(() => setSpeaking(false, turn));
}

/** Leaving the duel: the professor stops. */
export function stopQuestion(): void {
  speaking += 1;
  player?.pause();
  speakingListeners.forEach((l) => l(false));
}

let prefetched = '';
/** The rest of the questions load quietly in the background (the browser keeps them), so every duel starts at once. */
export function prefetchQuestions(lang: Lang = getLang()): void {
  const key = `${lang}|${appConfig().voices.questions}`;
  if (!accountsEnabled() || prefetched === key || typeof fetch === 'undefined') return;
  prefetched = key;
  void (async () => {
    for (const q of HALL_QUESTIONS) await fetch(questionUrl(q.id, lang), { priority: 'low' } as RequestInit).catch(() => null);
  })();
}

/* ---------- 🎙️ recording (admin page) ---------- */

export interface VoiceStatus {
  /** Recordings already kept in this voice + words. */
  ready: number;
  total: number;
}

type Kept = { lang: string; question: string; version: string }[];
const missing = (rows: Kept, voice: string) =>
  LANGS.flatMap((lang) => HALL_QUESTIONS.map((q) => ({ lang, id: q.id }))).filter(
    ({ lang, id }) => !rows.some((r) => r.lang === lang && r.question === id && r.version === questionVersion(voice, id, lang)),
  );

/** How many of the questions are recorded in this voice. */
export async function questionVoiceStatus(voice: string): Promise<VoiceStatus> {
  const { rows } = await adminApi.hallVoices();
  const total = LANGS.length * HALL_QUESTIONS.length;
  return { ready: total - missing(rows, voice).length, total };
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^;]*;/, 'data:audio/wav;'));
    reader.onerror = () => reject(new Error('read'));
    reader.readAsDataURL(blob);
  });

/**
 * Records every question still missing in this voice (Hebrew + English), one at a time; a busy voice (Google's small
 * quota) is waited out. `onProgress(ready, total)` after each. Throws when the voice keeps failing.
 */
export async function recordQuestionVoices(voice: string, onProgress: (status: VoiceStatus) => void): Promise<void> {
  const provider = getSpeechProvider();
  if (!provider?.generateSpeech) throw new Error('no voice');
  const { rows } = await adminApi.hallVoices();
  const todo = missing(rows, voice);
  const total = LANGS.length * HALL_QUESTIONS.length;
  let ready = total - todo.length;
  onProgress({ ready, total });
  for (const { lang, id } of todo) {
    const text = questionSpeechText(id, lang);
    let url = '';
    for (let attempt = 0; !url; attempt++) {
      try {
        url = await provider.generateSpeech({ text, voice, languageCode: speechLanguage(text) });
      } catch (error) {
        if (attempt >= 3) throw error;
        await wait(20_000); // a busy voice: wait it out
      }
    }
    const audioData = await toDataUrl(await (await fetch(url)).blob());
    URL.revokeObjectURL(url);
    await adminApi.saveHallVoice({ lang, question: id, version: questionVersion(voice, id, lang), audio: audioData });
    ready += 1;
    onProgress({ ready, total });
  }
}

/** The admin page's "▶️ listen": a sample sentence in a voice (not kept). */
export async function sampleVoice(voice: string, kind: 'story' | 'questions'): Promise<void> {
  const provider = getSpeechProvider();
  const el = audio();
  if (!provider?.generateSpeech || !el) throw new Error('no voice');
  const text = kind === 'questions' ? HALL_QUESTION_SPEECH_HE.battle : 'פַּעַם, בְּמַעְבָּדָה סוֹדִית, נוֹלַד גִּבּוֹר־עַל חָדָשׁ!';
  const url = await provider.generateSpeech({ text, voice, languageCode: speechLanguage(text) });
  el.pause();
  el.src = url;
  await tryPlay(el);
}
