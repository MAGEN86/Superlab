import { useCallback, useEffect, useRef, useState } from 'react';
import { liveSpeechAvailable, synthesizeSpeech } from '../services/speechService';
import type { Lang } from '../i18n';
import type { StoryTone } from '../types/hero';

const isDeviceSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;

/** The device voice for a language (a Hebrew page is never read by a foreign voice). */
const deviceVoice = (lang: Lang = 'he') =>
  isDeviceSupported() ? window.speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang)) : undefined;

/** 0.05s of silence – played inside the tap so Safari/iPad lets the same element play the AI voice later. */
const SILENT_WAV =
  'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';

/**
 * Plays the silence inside the tap. The element is reused between pages, so it must load the silence first –
 * otherwise play() resumes the PREVIOUS page's voice while this page's voice is still loading.
 */
function unlockWithSilence(audio: HTMLAudioElement): void {
  audio.onended = null;
  audio.onerror = null;
  audio.src = SILENT_WAV;
  audio.play()?.catch(() => {});
}

/** Plays `url` on an (already unlocked) audio element. */
function playUrl(audio: HTMLAudioElement, url: string, onDone: () => void): Promise<void> {
  audio.src = url;
  audio.onended = onDone;
  audio.onerror = onDone;
  return audio.play();
}

/** Text for TTS: no emoji, no stage quotes that some engines read aloud. */
export function speakableText(text: string): string {
  return text
    .replace(/\p{Extended_Pictographic}|️|‍/gu, '')
    .replace(/["״]/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export interface UseSpeechOptions {
  tone?: StoryTone;
  /** Explicit voice (e.g. the parents' voice preview); defaults to the saved setting. */
  voice?: string;
  /** The language of what is read (the book's language). Default Hebrew. */
  lang?: Lang;
  /** A reading finished by itself (not stopped, not replaced by another page) – the bedtime mode goes on from it. */
  onEnd?: () => void;
}

/**
 * "הקרא לי": natural Hebrew AI voice (Gemini TTS) whenever a key exists (also in demo mode).
 * The device voice is used only if it really is Hebrew – an English voice reading Hebrew is gibberish,
 * so otherwise the child gets a friendly "no voice right now" message instead.
 */
export function useSpeech(options: UseSpeechOptions = {}) {
  const deviceSupported = isDeviceSupported();
  const aiVoice = liveSpeechAvailable();
  const [speaking, setSpeaking] = useState(false);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const { tone, voice, lang = 'he' } = options;
  const onEndRef = useRef(options.onEnd);
  useEffect(() => {
    onEndRef.current = options.onEnd;
  });
  const [hasHebrewVoice, setHasHebrewVoice] = useState(() => Boolean(deviceVoice(lang)));
  const audioRef = useRef<HTMLAudioElement | null>(null);
  /** Bumped on every speak/stop so a slow AI response for an old page is ignored. */
  const requestRef = useRef(0);

  useEffect(() => {
    if (!deviceSupported) return;
    const synth = window.speechSynthesis;
    const onVoices = () => setHasHebrewVoice(Boolean(deviceVoice(lang)));
    onVoices();
    synth.addEventListener('voiceschanged', onVoices);
    return () => {
      synth.removeEventListener('voiceschanged', onVoices);
      synth.cancel();
    };
  }, [deviceSupported, lang]);

  const stopAll = useCallback(() => {
    requestRef.current++;
    audioRef.current?.pause();
    if (isDeviceSupported()) window.speechSynthesis.cancel();
    setSpeaking(false);
    setLoading(false);
  }, []);

  // Stop audio when the component using the hook unmounts.
  useEffect(() => stopAll, [stopAll]);

  /** Returns false when there is no Hebrew device voice (we never read Hebrew with a foreign voice). */
  const speakWithDevice = useCallback((text: string): boolean => {
    const own = deviceVoice(lang);
    if (!isDeviceSupported() || !own) return false;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang === 'en' ? 'en-US' : 'he-IL';
    utterance.voice = own;
    utterance.rate = 0.9;
    utterance.pitch = 1.1;
    const request = requestRef.current;
    const done = () => {
      setSpeaking(false);
      if (request === requestRef.current) onEndRef.current?.();
    };
    utterance.onend = done;
    utterance.onerror = done;
    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
    return true;
  }, [lang]);

  const speak = useCallback(
    async (raw: string) => {
      stopAll();
      setFailed(false);
      const text = speakableText(raw);
      if (!text) return;
      const request = requestRef.current;

      if (liveSpeechAvailable()) {
        // Unlock audio synchronously inside the tap (iPad/Safari block play() after an await).
        const audio = audioRef.current ?? new Audio();
        audioRef.current = audio;
        unlockWithSilence(audio);
        setLoading(true);
        try {
          const url = await synthesizeSpeech(text, { tone, voice });
          if (request !== requestRef.current) return; // page changed / stopped meanwhile
          if (url) {
            setLoading(false);
            setSpeaking(true);
            await playUrl(audio, url, () => {
              setSpeaking(false);
              if (request === requestRef.current) onEndRef.current?.();
            });
            return;
          }
        } catch {
          // fall through to the device voice
        }
        if (request !== requestRef.current) return;
        setLoading(false);
        setSpeaking(false);
      }
      if (!speakWithDevice(text)) setFailed(true);
    },
    [stopAll, speakWithDevice, tone, voice],
  );

  return {
    supported: aiVoice || (deviceSupported && hasHebrewVoice),
    /** "ai" = natural Gemini voice, "device" = built-in browser voice. */
    mode: aiVoice ? ('ai' as const) : ('device' as const),
    speaking,
    loading,
    /** The last attempt produced no Hebrew voice (show a friendly message). */
    failed,
    hasHebrewVoice: aiVoice || hasHebrewVoice,
    speak,
    stop: stopAll,
  };
}
