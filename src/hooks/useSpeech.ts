import { useCallback, useEffect, useState } from 'react';

const isSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;

const hebrewVoice = () => (isSupported() ? window.speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith('he')) : undefined);

/** Text for TTS: no emoji, no stage quotes that some engines read aloud. */
export function speakableText(text: string): string {
  return text
    .replace(/\p{Extended_Pictographic}|️|‍/gu, '')
    .replace(/["״]/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** "הקרא לי" – Hebrew (he-IL) text-to-speech via window.speechSynthesis. */
export function useSpeech() {
  const supported = isSupported();
  const [speaking, setSpeaking] = useState(false);
  const [hasHebrewVoice, setHasHebrewVoice] = useState(() => Boolean(hebrewVoice()));

  useEffect(() => {
    if (!supported) return;
    // Voices load asynchronously in Chrome.
    const synth = window.speechSynthesis;
    const onVoices = () => setHasHebrewVoice(Boolean(hebrewVoice()));
    synth.addEventListener('voiceschanged', onVoices);
    return () => {
      synth.removeEventListener('voiceschanged', onVoices);
      synth.cancel();
    };
  }, [supported]);

  const stop = useCallback(() => {
    if (!supported) return;
    window.speechSynthesis.cancel();
    setSpeaking(false);
  }, [supported]);

  const speak = useCallback(
    (text: string) => {
      if (!supported) return;
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(speakableText(text));
      utterance.lang = 'he-IL';
      const voice = hebrewVoice();
      if (voice) utterance.voice = voice;
      utterance.rate = 0.9;
      utterance.pitch = 1.1;
      utterance.onend = () => setSpeaking(false);
      utterance.onerror = () => setSpeaking(false);
      setSpeaking(true);
      window.speechSynthesis.speak(utterance);
    },
    [supported],
  );

  return { supported, speaking, hasHebrewVoice, speak, stop };
}
