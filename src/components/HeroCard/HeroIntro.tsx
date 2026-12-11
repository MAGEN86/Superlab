import { motion } from 'framer-motion';
import { useEffect, useRef } from 'react';
import { useT } from '../../hooks/useLang';
import { MOVIE_SECONDS, playHeroIntro } from '../../services/heroIntro';
import { loadSettings } from '../../services/storage';
import type { Hero } from '../../types/hero';

/**
 * 🎬 Full-screen intro of a NEW hero (5 s, with music when the device allows it) – then `onDone` shows the card. A small "skip" button ends it
 * early; a picture that can't be loaded skips it. Nothing to save or share – it just plays.
 */
export function HeroIntro({ hero, onDone }: { hero: Hero; onDone: () => void }) {
  const t = useT();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const skipRef = useRef<AbortController | null>(null);
  const doneRef = useRef(onDone);
  useEffect(() => {
    doneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const skip = new AbortController();
    skipRef.current = skip;
    let finished = false;
    // Safety net: whatever happens on this device, the card shows up after a few seconds at most.
    const safety = window.setTimeout(() => skip.abort(), (MOVIE_SECONDS + 4) * 1000);
    void playHeroIntro(hero, canvas, { sound: loadSettings().sounds, signal: skip.signal })
      .catch(() => {}) // no picture → straight to the card
      .finally(() => {
        window.clearTimeout(safety);
        if (finished) return;
        finished = true;
        doneRef.current();
      });
    return () => {
      // Unmounted (or StrictMode's test unmount): stop drawing, never call onDone from a dead intro.
      finished = true;
      window.clearTimeout(safety);
      skip.abort();
    };
  }, [hero]);

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b1026] p-3"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      role="dialog"
      aria-modal="true"
      aria-label={t('intro.label', { name: hero.name })}
    >
      {/* Square, as big as fits the screen (width or height, whichever is smaller). */}
      <canvas
        ref={canvasRef}
        className="rounded-3xl"
        style={{ width: 'min(calc(100vw - 1.5rem), calc(100svh - 1.5rem))', height: 'min(calc(100vw - 1.5rem), calc(100svh - 1.5rem))' }}
        aria-hidden
      />
      <button
        type="button"
        onClick={() => skipRef.current?.abort()}
        className="absolute bottom-[max(1rem,env(safe-area-inset-bottom))] end-4 min-h-12 rounded-2xl border-2 border-white/40 bg-white/15 px-4 text-lg font-bold text-white hover:bg-white/25"
      >
        {t('intro.skip')}
      </button>
    </motion.div>
  );
}
