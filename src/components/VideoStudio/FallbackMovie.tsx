import { AnimatePresence, motion, type TargetAndTransition } from 'framer-motion';
import { useEffect, useMemo, useState } from 'react';
import { ARENAS } from '../../data/adventureOptions';
import { heroArtInput } from '../../services/mock/heroArt';
import { renderHeroCutout } from '../../services/mock/heroImage';
import type { Hero, VideoClip, VideoMood } from '../../types/hero';

/**
 * Client-side "mini movie" (16:9, 10s) used when no Video API is available.
 * Mimics the Sample videos: Ken Burns camera, action beat with sparks / goofy villain,
 * and a final close-up hero shot, with Hebrew captions.
 */

export const MOVIE_SECONDS = 10;

const MOOD_BG: Record<VideoMood, string> = {
  epic: 'linear-gradient(180deg, #f97316 0%, #facc15 55%, #fb7185 100%)',
  funny: 'linear-gradient(180deg, #f9a8d4 0%, #fde68a 60%, #86efac 100%)',
  magical: 'linear-gradient(180deg, #4c1d95 0%, #7c3aed 50%, #38bdf8 100%)',
  calm: 'linear-gradient(180deg, #7dd3fc 0%, #bae6fd 60%, #e0f2fe 100%)',
};

const MOOD_PARTICLE: Record<VideoMood, string> = { epic: '⚡', funny: '🎈', magical: '✨', calm: '☁️' };

const times = (...t: number[]) => t.map((x) => x / MOVIE_SECONDS);

function heroMotion(action: VideoClip['settings']['action']): TargetAndTransition {
  const base = { duration: MOVIE_SECONDS, ease: 'easeInOut' as const };
  switch (action) {
    case 'fly':
      return {
        x: ['70%', '20%', '-25%', '-10%', '0%', '0%'],
        y: ['20%', '-15%', '5%', '-20%', '0%', '0%'],
        rotate: [-15, -10, 340, 355, 0, 0],
        transition: { ...base, times: times(0, 2.5, 4.5, 6.5, 8, 10) },
      };
    case 'victory-dance':
      return {
        x: ['0%', '-8%', '8%', '-8%', '8%', '0%', '0%'],
        y: ['0%', '-10%', '0%', '-10%', '0%', '0%', '0%'],
        rotate: [0, -12, 12, -12, 12, 360, 360],
        scaleX: [1, -1, 1, -1, 1, 1, 1],
        transition: { ...base, times: times(0, 1.5, 3, 4.5, 6, 7.8, 10) },
      };
    case 'fight-villain':
      return {
        x: ['40%', '25%', '0%', '-12%', '0%', '0%'],
        y: ['0%', '0%', '-12%', '0%', '0%', '0%'],
        rotate: [0, -5, -15, 5, 0, 0],
        transition: { ...base, times: times(0, 2, 3.8, 4.6, 7.5, 10) },
      };
    default:
      return {
        x: ['0%', '0%', '-6%', '6%', '0%', '0%'],
        y: ['20%', '0%', '-8%', '-8%', '0%', '0%'],
        rotate: [0, 0, -8, 8, 0, 0],
        transition: { ...base, times: times(0, 2, 4, 6, 8, 10) },
      };
  }
}

interface FallbackMovieProps {
  hero: Hero;
  clip: VideoClip;
}

/** Restart by remounting with a new `key`. */
export function FallbackMovie({ hero, clip }: FallbackMovieProps) {
  const [captionIndex, setCaptionIndex] = useState(0);
  const mood = clip.settings.mood;
  const action = clip.settings.action;

  // Mock heroes get a transparent cut-out; real AI images are shown as a framed portrait.
  const heroImage = useMemo(() => (hero.isMock ? renderHeroCutout(heroArtInput(hero, hero.variant)) : hero.imageUrl), [hero]);
  const villainEmoji = ARENAS[0].villainEmoji;

  useEffect(() => {
    const step = (MOVIE_SECONDS * 1000) / clip.captions.length;
    let i = 0;
    const timer = setInterval(() => {
      i++;
      if (i >= clip.captions.length) {
        clearInterval(timer);
        return;
      }
      setCaptionIndex(i);
    }, step);
    return () => clearInterval(timer);
  }, [clip.captions.length]);

  const particles = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => ({
        left: `${(i * 37) % 100}%`,
        delay: (i % 7) * 0.6,
        size: 18 + ((i * 11) % 22),
      })),
    [],
  );

  return (
    <div
      className="relative aspect-video w-full overflow-hidden rounded-3xl border-[3px] border-lab-ink shadow-soft"
      style={{ background: MOOD_BG[mood] }}
      role="img"
      aria-label={`סרטון: ${clip.captions.join(' ')}`}
    >
      {/* Camera: slow Ken Burns push-in, then a close-up at the end */}
      <motion.div
        className="absolute inset-0"
        initial={{ scale: 1 }}
        animate={{ scale: [1, 1.06, 1.1, 1.55] }}
        transition={{ duration: MOVIE_SECONDS, times: times(0, 4, 7.5, 10), ease: 'easeInOut' }}
      >
        {/* Floating mood particles */}
        {particles.map((p, i) => (
          <motion.span
            key={i}
            className="absolute select-none"
            style={{ left: p.left, fontSize: p.size, top: '100%' }}
            animate={{ top: ['105%', '-10%'], x: action === 'fly' ? ['0%', '-300%'] : 0 }}
            transition={{ duration: action === 'fly' ? 2.5 : 5, delay: p.delay, repeat: Infinity, ease: 'linear' }}
            aria-hidden
          >
            {action === 'victory-dance' && i % 2 ? '🎵' : MOOD_PARTICLE[mood]}
          </motion.span>
        ))}

        {/* Ground */}
        <div className="absolute inset-x-0 bottom-0 h-[14%] bg-lab-ink/15" />

        {/* Goofy villain for the fight action */}
        {action === 'fight-villain' && (
          <motion.span
            className="absolute bottom-[12%] start-[8%] text-[min(14vw,9rem)] leading-none select-none"
            animate={{
              x: ['-60%', '0%', '0%', '0%', '-40%'],
              rotate: [0, 0, 0, 720, 720],
              scale: [1, 1, 1, 0.4, 0.4],
              opacity: [1, 1, 1, 1, 0],
            }}
            transition={{ duration: MOVIE_SECONDS, times: times(0, 2, 4, 5.5, 7) }}
            aria-hidden
          >
            {villainEmoji}
          </motion.span>
        )}

        {/* Hero */}
        <motion.div
          className="absolute inset-x-0 bottom-[8%] mx-auto w-[42%] max-w-[420px]"
          animate={heroMotion(action)}
        >
          <img
            src={heroImage}
            alt=""
            draggable={false}
            className={hero.isMock ? 'w-full drop-shadow-xl' : 'aspect-square w-full rounded-3xl border-[3px] border-lab-ink object-cover shadow-soft'}
          />
        </motion.div>

        {/* Energy burst */}
        {mood !== 'calm' && (
          <motion.div
            className="font-display absolute top-[18%] start-[30%] rounded-2xl border-[3px] border-lab-ink bg-lab-yellow px-4 py-1 text-[min(6vw,3rem)] font-black select-none"
            initial={{ scale: 0, rotate: -20, opacity: 0 }}
            animate={{ scale: [0, 0, 1.3, 1, 0], opacity: [0, 0, 1, 1, 0], rotate: [-20, -20, 8, -4, 0] }}
            transition={{ duration: MOVIE_SECONDS, times: times(0, 4, 4.6, 6, 6.8) }}
            aria-hidden
          >
            {action === 'fight-villain' ? '💥 פּוֹף!' : action === 'fly' ? '🌀 ווּש!' : '🎉 יֶשׁ!'}
          </motion.div>
        )}
      </motion.div>

      {/* Captions */}
      <div className="absolute inset-x-0 bottom-3 flex justify-center px-3">
        <AnimatePresence mode="wait">
          <motion.p
            key={captionIndex}
            initial={{ y: 20, opacity: 0, scale: 0.9 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: -10, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 20 }}
            className="rounded-2xl border-[3px] border-lab-ink bg-white/95 px-4 py-1.5 text-center text-lg font-black sm:text-2xl"
          >
            {clip.captions[captionIndex]}
          </motion.p>
        </AnimatePresence>
      </div>

      {/* Progress bar */}
      <motion.div
        className="absolute bottom-0 start-0 h-1.5 bg-lab-pink"
        initial={{ width: '0%' }}
        animate={{ width: '100%' }}
        transition={{ duration: MOVIE_SECONDS, ease: 'linear' }}
      />
    </div>
  );
}
