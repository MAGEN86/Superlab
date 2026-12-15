import { motion, useReducedMotion, type Variants } from 'framer-motion';
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useT } from '../hooks/useLang';
import { hallSnapshot, subscribeHall } from '../services/hall';
import { playSound } from '../services/sound';
import { loadStories, subscribeLocalData } from '../services/storage';
import type { Hero, Story } from '../types/hero';

interface HomeProps {
  heroes: Hero[];
  onLab: () => void;
  onGallery: () => void;
  /** "📚 my stories" (no door when stories are switched off on the admin page). */
  onStories?: () => void;
  /** "🏛️ the Hall of Heroes" (no door until the owner opens it – the owner always sees it). */
  onHall?: () => void;
}

/** The books whose main hero is still in the gallery. */
function shelfStories(heroes: Hero[]): Story[] {
  const ids = new Set(heroes.map((h) => h.id));
  return loadStories().filter((s) => ids.has(s.heroId));
}

/** How many of the newest heroes / books peek out of their door. */
const PEEK = 3;

/** The doors: slide in, grow a little on hover, squash on tap (children react to the same states). */
const door: Variants = {
  hidden: { y: 24, opacity: 0 },
  show: { y: 0, opacity: 1 },
  hover: { scale: 1.03 },
  tap: { scale: 0.95 },
};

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
          className="pointer-events-none absolute text-xl sm:text-3xl"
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

/** Three cards fanned out (the middle one in front); they spread wider on hover. */
const FAN = [
  { rotate: -13, y: 5, place: '-translate-x-[1.6rem] sm:-translate-x-[3rem]' },
  { rotate: 0, y: -3, place: 'z-10' },
  { rotate: 13, y: 5, place: 'translate-x-[1.6rem] sm:translate-x-[3rem]' },
];

/**
 * The newest heroes (cards) or books (covers) fanned out, with a count badge – or three mystery cards before the
 * first one. The fan box has a fixed size, so the cards never spill over the door's title.
 */
function Fan({
  pictures,
  placeholders,
  count,
  book = false,
  compact = false,
}: {
  pictures: { key: string; src?: string }[];
  placeholders: string[];
  count: number;
  book?: boolean;
  /** Phones with four doors: a smaller fan, so every door still fits on one screen. */
  compact?: boolean;
}) {
  const reduceMotion = useReducedMotion();
  const shape = `border-[3px] border-lab-ink shadow-[0_3px_0_#1e1b4b] ${book ? 'rounded-e-lg rounded-s-sm border-s-[6px]' : 'rounded-xl'}`;
  // Card size: phones (the door is a short row) → bigger screens. The spread follows the card width.
  const size = compact
    ? 'h-[3.4rem] w-[2.6rem] sm:h-28 sm:w-[5.25rem] text-2xl sm:text-4xl'
    : 'h-[4.5rem] w-[3.4rem] sm:h-32 sm:w-24 text-3xl sm:text-5xl';
  return (
    <span
      className={`relative flex shrink-0 items-center justify-center ${compact ? 'h-[4.25rem] w-[6rem] sm:h-32 sm:w-44' : 'h-24 w-[7.25rem] sm:h-40 sm:w-52'}`}
      aria-hidden
    >
      {FAN.map((f, i) => {
        // The newest is the middle card; one alone stands in the middle, two take the sides.
        const slot = pictures.length === 1 ? [-1, 0, -1][i] : pictures.length === 2 ? [0, -1, 1][i] : [1, 0, 2][i];
        const picture = pictures[slot];
        if (pictures.length > 0 && !picture) return null;
        return (
          <span key={picture?.key ?? i} className={`absolute ${f.place}`}>
            <motion.span initial={false} animate={{ rotate: f.rotate, y: f.y }} variants={{ hover: { rotate: f.rotate * 1.7, y: f.y - 6 } }} className="block">
              <motion.span
                className="block"
                animate={reduceMotion ? undefined : { y: [0, -4, 0] }}
                transition={{ duration: 2.3, repeat: Infinity, delay: i * 0.33, ease: 'easeInOut' }}
              >
                {picture?.src ? (
                  <img src={picture.src} alt="" className={`block bg-white object-cover ${size} ${shape}`} />
                ) : (
                  <span className={`grid place-items-center bg-gradient-to-br from-lab-purple to-lab-pink font-black text-white ${size} ${shape}`}>
                    {placeholders[i]}
                  </span>
                )}
              </motion.span>
            </motion.span>
          </span>
        );
      })}
      {count > 0 && (
        <motion.span
          className="absolute -end-1 -top-1 z-20 grid size-9 place-items-center rounded-full border-[3px] border-lab-ink bg-lab-pink text-sm font-black text-white shadow-[0_3px_0_#1e1b4b] sm:-end-2 sm:size-11 sm:text-lg"
          animate={reduceMotion ? undefined : { scale: [1, 1.15, 1] }}
          transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
        >
          {count}
        </motion.span>
      )}
    </span>
  );
}

/**
 * The heroes / stories door: the same shape for both, so they are the same size. Phones: a row – title and count on
 * the start side, the fan on the end side. Bigger screens: the fan above the title.
 */
function SideDoor({
  onClick,
  title,
  caption,
  fan,
  delay,
  className,
  titleShadow,
  captionClass,
  children,
}: {
  onClick: () => void;
  title: string;
  caption: string;
  fan: ReactNode;
  delay: number;
  className: string;
  titleShadow: string;
  captionClass: string;
  children?: ReactNode;
}) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      variants={door}
      initial="hidden"
      animate="show"
      whileHover="hover"
      whileTap="tap"
      transition={{ delay }}
      className={`group relative flex min-h-0 items-center justify-between gap-2 overflow-hidden rounded-[1.75rem] border-[3px] border-lab-ink ps-4 pe-2 py-2 sm:flex-col-reverse sm:justify-center sm:gap-3 sm:rounded-[2rem] sm:p-5 ${className}`}
    >
      {children}
      <span className="relative flex min-w-0 flex-1 flex-col items-center gap-1.5 text-center sm:flex-none sm:gap-2">
        <span className={`font-display whitespace-nowrap text-2xl leading-tight font-black max-[350px]:text-xl max-sm:ltr:text-[1.3rem] sm:text-4xl ${titleShadow}`}>{title}</span>
        <span className={`text-balance rounded-2xl px-3 py-0.5 text-[0.8rem] font-bold min-[390px]:text-sm sm:px-4 sm:py-1 sm:text-lg ${captionClass}`}>{caption}</span>
      </span>
      <span className="relative">{fan}</span>
    </motion.button>
  );
}

/**
 * The first screen: the lab's name, Professor Owl's welcome and the doors – "🧪 into the lab" (the creator: a
 * bubbling neon potion, the biggest door), and two equal doors: "my superheroes" (the gallery: a fan of
 * collectible cards with the newest heroes) and "📚 my stories" (every book: the newest covers).
 * Phones: the whole page fits one screen – the lab door on top, the two doors in rows under it.
 * Bigger screens: the lab door on the start side, the two doors stacked beside it.
 * Sits on the dark secret-lab backdrop (App draws it), so its own texts are light.
 */
export function Home({ heroes, onLab, onGallery, onStories, onHall }: HomeProps) {
  const t = useT();
  const reduceMotion = useReducedMotion();
  // Read from storage on every render (a memory copy – cheap); `version` re-renders when the stored books change.
  const [, setVersion] = useState(0);
  const stories = shelfStories(heroes);
  // Books from the cloud copy (it arrives a moment after the lab opens) show up on the door too.
  useEffect(() => subscribeLocalData(() => setVersion((v) => v + 1)), []);
  const bubbles = Array.from({ length: 9 }, (_, i) => ({
    left: `${8 + ((i * 37) % 86)}%`,
    size: 10 + ((i * 7) % 18),
    delay: (i * 0.45) % 3,
    duration: 2.6 + ((i * 5) % 4) * 0.5,
    color: ['#22d3ee', '#a3e635', '#f9a8d4', '#facc15'][i % 4],
  }));
  const hall = useSyncExternalStore(subscribeHall, hallSnapshot);
  const hallEntries = hall?.entries ?? [];
  // The doors beside the lab: heroes, + stories, + the hall.
  const side = 1 + (onStories ? 1 : 0) + (onHall ? 1 : 0);
  const three = side >= 2;
  const four = side === 3;

  return (
    <section
      className="mx-auto flex max-w-4xl flex-col items-center gap-3 text-center max-sm:h-[calc(100dvh-var(--header-h,4rem)-4.5rem)] max-sm:min-h-[31rem] sm:gap-8 sm:py-6"
      aria-labelledby="home-title"
    >
      {/* Phones: the owl stands beside the title (one line less), bigger screens: above it. */}
      <div className="flex shrink-0 flex-col items-center gap-1 sm:gap-2">
        <div className="flex items-center gap-2 sm:flex-col sm:gap-2">
          <motion.span
            aria-hidden
            className="text-5xl leading-none sm:text-7xl"
            animate={reduceMotion ? undefined : { y: [0, -6, 0], rotate: [0, -5, 5, 0] }}
            transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
          >
            🦉
          </motion.span>
          <h1
            id="home-title"
            className="font-display text-[2rem] leading-tight font-black text-white drop-shadow-[0_0_14px_rgb(168_85_247_/_0.8)] sm:text-5xl lg:text-6xl"
          >
            {t('app.title')}
          </h1>
        </div>
        <p className="max-w-xl text-sm font-semibold text-cyan-100 max-sm:[@media(max-height:700px)]:hidden sm:text-xl">{t('home.welcome')}</p>
      </div>

      <div
        className={`grid w-full gap-3 max-sm:min-h-0 max-sm:flex-1 sm:grid-cols-2 ${
          four
            ? 'max-sm:grid-rows-[1.15fr_1fr_1fr_1fr] max-sm:gap-2.5 sm:grid-rows-3 sm:gap-5'
            : three
              ? 'max-sm:grid-rows-[1.35fr_1fr_1fr] sm:grid-rows-2 sm:gap-7'
              : 'max-sm:grid-rows-[1.35fr_1fr] sm:gap-7'
        }`}
      >
        {/* 🧪 The lab door: a bubbling, glowing potion – the biggest door. */}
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
          className={`group relative flex min-h-0 flex-col items-center justify-center gap-1 overflow-hidden rounded-[2rem] border-[3px] border-lab-ink bg-gradient-to-br from-lab-purple via-fuchsia-600 to-indigo-700 p-3 text-white shadow-[0_6px_0_var(--color-lab-ink),0_0_36px_rgb(34_211_238_/_0.5)] sm:gap-3 sm:p-6 sm:shadow-[0_8px_0_var(--color-lab-ink),0_0_36px_rgb(34_211_238_/_0.5)] ${
            four ? 'max-sm:flex-row max-sm:flex-wrap max-sm:gap-x-3 max-sm:py-2 sm:row-span-3 sm:min-h-[36rem]' : three ? 'sm:row-span-2 sm:min-h-[30rem]' : 'sm:min-h-72'
          }`}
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
                animate={{ y: [0, -520], opacity: [0, 0.8, 0] }}
                transition={{ duration: b.duration, delay: b.delay, repeat: Infinity, ease: 'easeOut' }}
              />
            ))}
          <Sparkles
            items={[
              { e: '⚡', left: '8%', top: '12%' },
              { e: '✨', left: '84%', top: '14%' },
              { e: '🧬', left: '84%', top: '68%' },
            ]}
          />
          <Shine />

          {/* the potion: a pulsing glow behind a shaking flask that tips over on hover (room around it: never cut) */}
          <span className="relative grid shrink-0 place-items-center p-1 sm:p-3">
            <motion.span
              aria-hidden
              className="absolute size-24 rounded-full bg-lab-neon/50 blur-2xl sm:size-40"
              animate={reduceMotion ? undefined : { scale: [0.8, 1.15, 0.8], opacity: [0.5, 0.9, 0.5] }}
              transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
            />
            <motion.span aria-hidden className="relative inline-block" variants={{ hover: { rotate: -25, y: -6 }, tap: { rotate: -35 } }}>
              <motion.span
                className="inline-block text-6xl leading-none drop-shadow-[0_0_16px_#22d3ee] max-sm:[@media(max-height:700px)]:text-5xl sm:text-[9rem]"
                animate={reduceMotion ? undefined : { rotate: [0, -10, 10, -6, 0], y: [0, -3, 0] }}
                transition={{ duration: 1.4, repeat: Infinity, repeatDelay: 1.8 }}
              >
                🧪
              </motion.span>
            </motion.span>
          </span>

          {/* Phones with four doors: the potion beside the title, the hint under both (the door is shorter). */}
          <span className={`relative flex flex-col items-center gap-1 sm:contents ${four ? '' : 'contents'}`}>
            <span className="relative whitespace-nowrap font-display text-[2rem] leading-tight font-black [text-shadow:0_3px_0_#1e1b4b] sm:text-[2.6rem] lg:text-5xl">{t('home.lab')}</span>
            <span className="relative rounded-full bg-black/25 px-4 py-0.5 text-base font-bold text-cyan-100 sm:py-1 sm:text-xl">{t('home.labHint')}</span>
          </span>
        </motion.button>

        {/* 🃏 The heroes door: a fan of collectible cards. */}
        <SideDoor
          onClick={() => {
            playSound('pop');
            onGallery();
          }}
          title={t('home.heroes')}
          caption={heroes.length === 0 ? t('home.heroesEmpty') : heroes.length === 1 ? t('home.heroesOne') : t('home.heroesCount', { count: heroes.length })}
          fan={<Fan compact={four} pictures={heroes.slice(0, PEEK).map((h) => ({ key: h.id, src: h.imageUrl }))} placeholders={['❓', '🦸', '❓']} count={heroes.length} />}
          delay={0.08}
          className={`bg-gradient-to-br from-lab-yellow via-amber-400 to-lab-orange text-lab-ink shadow-[0_6px_0_var(--color-lab-ink),0_0_30px_rgb(250_204_21_/_0.45)] sm:shadow-[0_8px_0_var(--color-lab-ink),0_0_36px_rgb(250_204_21_/_0.45)] ${three ? '' : 'sm:min-h-72'}`}
          titleShadow="[text-shadow:0_3px_0_#fff]"
          captionClass="bg-white/65"
        >
          {/* comic halftone dots + sun rays */}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-25"
            style={{ backgroundImage: 'radial-gradient(#1e1b4b 1.5px, transparent 1.5px)', backgroundSize: '14px 14px' }}
          />
          <motion.span
            aria-hidden
            className="pointer-events-none absolute left-1/2 top-1/2 size-[520px] -translate-x-1/2 -translate-y-1/2 opacity-30"
            style={{ background: 'repeating-conic-gradient(#fff 0deg 10deg, transparent 10deg 24deg)' }}
            animate={reduceMotion ? undefined : { rotate: 360 }}
            transition={{ duration: 40, repeat: Infinity, ease: 'linear' }}
          />
          <Sparkles
            items={[
              { e: '⭐', left: '46%', top: '6%' },
              { e: '💥', left: '4%', top: '70%' },
            ]}
          />
          <Shine delay={1.6} />
        </SideDoor>

        {/* 📚 The stories door: the newest book covers leaning on each other. */}
        {onStories && (
          <SideDoor
            onClick={() => {
              playSound('page');
              onStories();
            }}
            title={t('home.stories')}
            caption={stories.length === 0 ? t('home.storiesEmpty') : stories.length === 1 ? t('home.storiesOne') : t('home.storiesCount', { count: stories.length })}
            fan={<Fan book compact={four} pictures={stories.slice(0, PEEK).map((s) => ({ key: s.id, src: s.pages[0]?.imageUrl }))} placeholders={['📕', '📖', '📗']} count={stories.length} />}
            delay={0.16}
            className="bg-gradient-to-br from-emerald-400 via-teal-500 to-sky-600 text-white shadow-[0_6px_0_var(--color-lab-ink),0_0_30px_rgb(45_212_191_/_0.45)] sm:shadow-[0_8px_0_var(--color-lab-ink),0_0_36px_rgb(45_212_191_/_0.45)]"
            titleShadow="[text-shadow:0_3px_0_#1e1b4b]"
            captionClass="bg-black/25 text-cyan-50"
          >
            {/* faint page lines */}
            <span
              aria-hidden
              className="pointer-events-none absolute inset-0 opacity-15"
              style={{ backgroundImage: 'repeating-linear-gradient(0deg, #fff 0 2px, transparent 2px 22px)' }}
            />
            <Sparkles
              items={[
                { e: '✨', left: '46%', top: '6%' },
                { e: '⭐', left: '4%', top: '70%' },
              ]}
            />
            <Shine delay={0.8} />
          </SideDoor>
        )}

        {/* 🏛️ The Hall of Heroes door: royal red with a gold frame, crowns, and this week's heroes in the fan. */}
        {onHall && (
          <SideDoor
            onClick={() => {
              playSound('fanfare');
              onHall();
            }}
            title={t('home.hall')}
            caption={hallEntries.length === 0 ? t('home.hallEmpty') : hallEntries.length === 1 ? t('home.hallOne') : t('home.hallCount', { count: hallEntries.length })}
            fan={
              <Fan
                compact={four}
                pictures={hallEntries.slice(0, PEEK).map((e) => ({ key: e.id, src: e.picture }))}
                placeholders={['⭐', '👑', '⭐']}
                count={hallEntries.length}
              />
            }
            delay={0.24}
            className="border-amber-300! bg-gradient-to-br from-rose-500 via-red-600 to-rose-800 text-amber-50 shadow-[0_6px_0_var(--color-lab-ink),0_0_30px_rgb(251_191_36_/_0.55)] ring-2 ring-lab-ink sm:shadow-[0_8px_0_var(--color-lab-ink),0_0_36px_rgb(251_191_36_/_0.55)]"
            titleShadow="[text-shadow:0_3px_0_#1e1b4b]"
            captionClass="bg-black/25 text-amber-100"
          >
            {/* faint golden pillars */}
            <span
              aria-hidden
              className="pointer-events-none absolute inset-0 opacity-15"
              style={{ backgroundImage: 'repeating-linear-gradient(90deg, #fcd34d 0 3px, transparent 3px 34px)' }}
            />
            <Sparkles
              items={[
                { e: '👑', left: '46%', top: '4%' },
                { e: '✨', left: '4%', top: '68%' },
              ]}
            />
            <Shine delay={2.4} />
          </SideDoor>
        )}
      </div>
    </section>
  );
}
