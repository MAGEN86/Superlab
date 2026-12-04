import { useCallback, useEffect, useRef, useState } from 'react';
import { liveSpeechAvailable, synthesizeSpeech } from '../services/speechService';
import type { StoryTone } from '../types/hero';

const isDeviceSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;

const hebrewVoice = () =>
  isDeviceSupported() ? window.speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith('he')) : undefined;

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
  const [hasHebrewVoice, setHasHebrewVoice] = useState(() => Boolean(hebrewVoice()));
  const audioRef = useRef<HTMLAudioElement | null>(null);
  /** Bumped on every speak/stop so a slow AI response for an old page is ignored. */
  const requestRef = useRef(0);
  const { tone, voice } = options;

  useEffect(() => {
    if (!deviceSupported) return;
    const synth = window.speechSynthesis;
    const onVoices = () => setHasHebrewVoice(Boolean(hebrewVoice()));
    synth.addEventListener('voiceschanged', onVoices);
    return () => {
      synth.removeEventListener('voiceschanged', onVoices);
      synth.cancel();
    };
  }, [deviceSupported]);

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
    const he = hebrewVoice();
    if (!isDeviceSupported() || !he) return false;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'he-IL';
    utterance.voice = he;
    utterance.rate = 0.9;
    utterance.pitch = 1.1;
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
    return true;
  }, []);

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
            await playUrl(audio, url, () => setSpeaking(false));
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
