import { motion, useReducedMotion, type Variants } from 'framer-motion';
import { useT } from '../hooks/useLang';
import { playSound } from '../services/sound';
import type { Hero } from '../types/hero';

interface HomeProps {
  heroes: Hero[];
  onLab: () => void;
  onGallery: () => void;
}

/** How many of the newest heroes peek out of the "my superheroes" door. */
const PEEK = 3;

/** Both doors: slide in, grow a little on hover, squash on tap (children react to the same states). */
const door: Variants = {
  hidden: { y: 24, opacity: 0 },
  show: { y: 0, opacity: 1 },
  hover: { scale: 1.03 },
  tap: { scale: 0.95 },
};

/** The three cards of the hero door fan out, and spread wider on hover. */
const FAN = [
  { rotate: -14, x: -34, y: 8, hoverRotate: -22, hoverX: -58 },
  { rotate: 0, x: 0, y: -6, hoverRotate: 0, hoverX: 0 },
  { rotate: 14, x: 34, y: 8, hoverRotate: 22, hoverX: 58 },
];

/** A light band that sweeps across a door every few seconds (decorative). */
function Shine({ delay = 0 }: { delay?: number }) {
  const reduceMotion = useReducedMotion();
  if (reduceMotion) return null;
  return (
    <motion.span
      aria-hidden
      className="pointer-events-none absolute inset-y-0 w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-white/45 to-transparent"
      initial={{ left: '-50%' }}
      animate={{ left: ['-50%', '150%'] }}
      transition={{ duration: 1.1, repeat: Infinity, repeatDelay: 3.2, delay, ease: 'easeInOut' }}
    />
  );
}

/** Little twinkling sparkles at fixed spots of a door (physical positions: it is a picture). */
function Sparkles({ items }: { items: { e: string; left: string; top: string }[] }) {
  const reduceMotion = useReducedMotion();
  return (
    <>
      {items.map((s, i) => (
        <motion.span
          key={`${s.left}-${s.top}`}
          aria-hidden
          className="pointer-events-none absolute text-2xl sm:text-3xl"
          style={{ left: s.left, top: s.top }}
          animate={reduceMotion ? undefined : { scale: [0.6, 1.15, 0.6], opacity: [0.4, 1, 0.4], rotate: [0, 20, 0] }}
          transition={{ duration: 1.8 + i * 0.4, repeat: Infinity, delay: i * 0.5, ease: 'easeInOut' }}
        >
          {s.e}
        </motion.span>
      ))}
    </>
  );
}

/**
 * The first screen: the lab's name, Professor Owl's welcome and two big doors –
 * "🧪 into the lab" (the creator: a bubbling neon potion) and "my superheroes" (the gallery: a fan of
 * collectible cards with the newest heroes, or mystery "?" cards before the first one).
 * Sits on the dark secret-lab backdrop (App draws it), so its own texts are light.
 */
export function Home({ heroes, onLab, onGallery }: HomeProps) {
  const t = useT();
  const reduceMotion = useReducedMotion();
  const newest = heroes.slice(0, PEEK);
  const bubbles = Array.from({ length: 9 }, (_, i) => ({
    left: `${8 + ((i * 37) % 86)}%`,
    size: 10 + ((i * 7) % 18),
    delay: (i * 0.45) % 3,
    duration: 2.6 + ((i * 5) % 4) * 0.5,
    color: ['#22d3ee', '#a3e635', '#f9a8d4', '#facc15'][i % 4],
  }));
  const cardBorder = 'border-[3px] border-lab-ink shadow-[0_4px_0_#1e1b4b]';

  return (
    <section className="mx-auto flex max-w-4xl flex-col items-center gap-4 text-center max-sm:h-[calc(100dvh-var(--header-h,4rem)-4.5rem)] max-sm:min-h-[30rem] sm:gap-8 sm:py-6" aria-labelledby="home-title">
      <div className="flex shrink-0 flex-col items-center gap-1 sm:gap-2">
        <motion.span
          aria-hidden
          className="text-6xl leading-none sm:text-8xl"
          animate={reduceMotion ? undefined : { y: [0, -8, 0], rotate: [0, -5, 5, 0] }}
          transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
        >
          🦉
        </motion.span>
        <h1
          id="home-title"
          className="font-display text-4xl font-black text-white drop-shadow-[0_0_14px_rgb(168_85_247_/_0.8)] sm:text-5xl lg:text-6xl"
        >
          {t('app.title')}
        </h1>
        <p className="max-w-xl text-base font-semibold text-cyan-100 max-sm:[@media(max-height:720px)]:hidden sm:text-xl">{t('home.welcome')}</p>
      </div>

      <div className="grid w-full gap-4 max-sm:min-h-0 max-sm:flex-1 max-sm:grid-rows-2 sm:grid-cols-2 sm:gap-7">
        {/* 🧪 The lab door: a bubbling, glowing potion. */}
        <motion.button
          type="button"
          onClick={() => {
            playSound('whoosh');
            onLab();
          }}
          variants={door}
          initial="hidden"
          animate="show"
          whileHover="hover"
          whileTap="tap"
          className="group relative flex min-h-44 flex-col items-center justify-center gap-1 overflow-hidden rounded-[2rem] border-[3px] border-lab-ink bg-gradient-to-br from-lab-purple via-fuchsia-600 to-indigo-700 p-4 sm:gap-2 sm:p-6 text-white shadow-[0_8px_0_var(--color-lab-ink),0_0_36px_rgb(34_211_238_/_0.5)] sm:min-h-72"
        >
          {/* faint neon grid */}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-20"
            style={{
              backgroundImage: 'linear-gradient(#22d3ee 1px, transparent 1px), linear-gradient(90deg, #22d3ee 1px, transparent 1px)',
              backgroundSize: '28px 28px',
            }}
          />
          {/* bubbles rising from the bottom */}
          {!reduceMotion &&
            bubbles.map((b) => (
              <motion.span
                key={b.left}
                aria-hidden
                className="pointer-events-none absolute -bottom-8 rounded-full"
                style={{ left: b.left, width: b.size, height: b.size, background: b.color, boxShadow: `0 0 12px ${b.color}`, opacity: 0.7 }}
                animate={{ y: [0, -340], opacity: [0, 0.8, 0] }}
                transition={{ duration: b.duration, delay: b.delay, repeat: Infinity, ease: 'easeOut' }}
              />
            ))}
          <Sparkles
            items={[
              { e: '⚡', left: '8%', top: '10%' },
              { e: '✨', left: '82%', top: '14%' },
              { e: '🧬', left: '84%', top: '66%' },
            ]}
          />
          <Shine />

          {/* the potion: a pulsing glow behind a shaking flask that tips over on hover */}
          <span className="relative grid place-items-center">
            <motion.span
              aria-hidden
              className="absolute size-28 rounded-full bg-lab-neon/50 blur-2xl sm:size-36"
              animate={reduceMotion ? undefined : { scale: [0.8, 1.15, 0.8], opacity: [0.5, 0.9, 0.5] }}
              transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
            />
            <motion.span aria-hidden className="relative inline-block" variants={{ hover: { rotate: -25, y: -6 }, tap: { rotate: -35 } }}>
              <motion.span
                className="inline-block text-7xl leading-none drop-shadow-[0_0_16px_#22d3ee] max-sm:[@media(max-height:760px)]:text-6xl sm:text-9xl"
                animate={reduceMotion ? undefined : { rotate: [0, -10, 10, -6, 0], y: [0, -4, 0] }}
                transition={{ duration: 1.4, repeat: Infinity, repeatDelay: 1.8 }}
              >
                🧪
              </motion.span>
            </motion.span>
          </span>

          <span className="relative font-display text-3xl font-black [text-shadow:0_3px_0_#1e1b4b] sm:text-4xl">{t('home.lab')}</span>
          <span className="relative rounded-full bg-black/25 px-4 py-1 text-base font-bold text-cyan-100 sm:text-lg">{t('home.labHint')}</span>
        </motion.button>

        {/* 🃏 The heroes door: a fan of collectible cards. */}
        <motion.button
          type="button"
          onClick={() => {
            playSound('pop');
            onGallery();
          }}
          variants={door}
          initial="hidden"
          animate="show"
          whileHover="hover"
          whileTap="tap"
          transition={{ delay: 0.08 }}
          className="group relative flex min-h-44 flex-col items-center justify-center gap-1 overflow-hidden rounded-[2rem] border-[3px] border-lab-ink bg-gradient-to-br from-lab-yellow via-amber-400 to-lab-orange p-4 sm:gap-2 sm:p-6 text-lab-ink shadow-[0_8px_0_var(--color-lab-ink),0_0_36px_rgb(250_204_21_/_0.45)] sm:min-h-72"
        >
          {/* comic halftone dots + sun rays */}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-25"
            style={{ backgroundImage: 'radial-gradient(#1e1b4b 1.5px, transparent 1.5px)', backgroundSize: '14px 14px' }}
          />
          <motion.span
            aria-hidden
            className="pointer-events-none absolute left-1/2 top-[38%] size-[520px] -translate-x-1/2 -translate-y-1/2 opacity-30"
            style={{ background: 'repeating-conic-gradient(#fff 0deg 10deg, transparent 10deg 24deg)' }}
            animate={reduceMotion ? undefined : { rotate: 360 }}
            transition={{ duration: 40, repeat: Infinity, ease: 'linear' }}
          />
          <Sparkles
            items={[
              { e: '⭐', left: '8%', top: '12%' },
              { e: '✨', left: '84%', top: '10%' },
              { e: '💥', left: '6%', top: '64%' },
            ]}
          />
          <Shine delay={1.6} />

          {/* the card fan: the newest heroes, or three mystery cards before the first hero */}
          <span className="relative mb-1 flex h-28 w-48 items-center justify-center max-sm:[@media(max-height:760px)]:h-20 max-sm:[@media(max-height:760px)]:scale-[0.8] sm:mb-2 sm:h-40" aria-hidden>
            {FAN.map((f, i) => {
              // The newest hero is the middle card; one hero stands alone in the middle, two take the sides.
              const slot = newest.length === 1 ? [-1, 0, -1][i] : newest.length === 2 ? [0, -1, 1][i] : [1, 0, 2][i];
              const hero = newest[slot];
              if (newest.length > 0 && !hero) return null;
              return (
                <motion.span
                  key={hero?.id ?? i}
                  className={`absolute ${i === 1 ? 'z-10' : ''}`}
                  initial={false}
                  animate={{ rotate: f.rotate, x: f.x, y: f.y }}
                  variants={{ hover: { rotate: f.hoverRotate, x: f.hoverX, y: f.y - 8 } }}
                >
                  <motion.span
                    className="block"
                    animate={reduceMotion ? undefined : { y: [0, -5, 0] }}
                    transition={{ duration: 2.2, repeat: Infinity, delay: i * 0.35, ease: 'easeInOut' }}
                  >
                    {hero ? (
                      <img src={hero.imageUrl} alt="" className={`h-[5.5rem] w-[4.5rem] rounded-xl bg-white object-cover sm:h-32 sm:w-24 ${cardBorder}`} />
                    ) : (
                      <span
                        className={`grid h-[5.5rem] w-[4.5rem] place-items-center rounded-xl bg-gradient-to-br from-lab-purple to-lab-pink text-4xl font-black text-white sm:h-32 sm:w-24 sm:text-5xl ${cardBorder}`}
                      >
                        {i === 1 ? '🦸' : '❓'}
                      </span>
                    )}
                  </motion.span>
                </motion.span>
              );
            })}
            {heroes.length > 0 && (
              <motion.span
                className="absolute -end-4 -top-3 z-20 grid size-11 place-items-center rounded-full border-[3px] border-lab-ink bg-lab-pink text-lg font-black text-white shadow-[0_3px_0_#1e1b4b]"
                animate={reduceMotion ? undefined : { scale: [1, 1.15, 1] }}
                transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
              >
                {heroes.length}
              </motion.span>
            )}
          </span>

          <span className="relative font-display text-3xl font-black [text-shadow:0_3px_0_#fff] sm:text-4xl">{t('home.heroes')}</span>
          <span className="relative rounded-full bg-white/60 px-4 py-1 text-base font-bold sm:text-lg">
            {heroes.length === 0
              ? t('home.heroesEmpty')
              : heroes.length === 1
                ? t('home.heroesOne')
                : t('home.heroesCount', { count: heroes.length })}
          </span>
        </motion.button>
      </div>
    </section>
  );
}
