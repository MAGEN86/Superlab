import { useCallback, useEffect, useRef, useState } from 'react';
import { liveSpeechAvailable, synthesizeSpeech } from '../services/speechService';
import type { StoryTone } from '../types/hero';

const isDeviceSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;

const hebrewVoice = () =>
  isDeviceSupported() ? window.speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith('he')) : undefined;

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
 * "הקרא לי": natural AI voice (Gemini TTS) when available, otherwise the device's he-IL voice.
 * Any AI failure falls back to the device voice, so reading always works.
 */
export function useSpeech(options: UseSpeechOptions = {}) {
  const deviceSupported = isDeviceSupported();
  const aiVoice = liveSpeechAvailable();
  const [speaking, setSpeaking] = useState(false);
  const [loading, setLoading] = useState(false);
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
    audioRef.current = null;
    if (isDeviceSupported()) window.speechSynthesis.cancel();
    setSpeaking(false);
    setLoading(false);
  }, []);

  // Stop audio when the component using the hook unmounts.
  useEffect(() => stopAll, [stopAll]);

  const speakWithDevice = useCallback((text: string) => {
    if (!isDeviceSupported()) return;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'he-IL';
    const he = hebrewVoice();
    if (he) utterance.voice = he;
    utterance.rate = 0.9;
    utterance.pitch = 1.1;
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  }, []);

  const speak = useCallback(
    async (raw: string) => {
      stopAll();
      const text = speakableText(raw);
      if (!text) return;
      const request = requestRef.current;

      if (liveSpeechAvailable()) {
        setLoading(true);
        try {
          const url = await synthesizeSpeech(text, { tone, voice });
          if (request !== requestRef.current) return; // page changed / stopped meanwhile
          if (url) {
            const audio = new Audio(url);
            audioRef.current = audio;
            audio.onended = () => setSpeaking(false);
            audio.onerror = () => setSpeaking(false);
            setLoading(false);
            setSpeaking(true);
            await audio.play();
            return;
          }
        } catch {
          // fall through to the device voice
        }
        if (request !== requestRef.current) return;
        setLoading(false);
      }
      speakWithDevice(text);
    },
    [stopAll, speakWithDevice, tone, voice],
  );

  return {
    supported: aiVoice || deviceSupported,
    /** "ai" = natural Gemini voice, "device" = built-in browser voice. */
    mode: aiVoice ? ('ai' as const) : ('device' as const),
    speaking,
    loading,
    hasHebrewVoice: aiVoice || hasHebrewVoice,
    speak,
    stop: stopAll,
  };
}
