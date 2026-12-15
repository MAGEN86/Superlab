import { motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useEffect } from 'react';
import { useLang, useT } from '../../hooks/useLang';
import { animalName, heroItemName } from '../../i18n/options';
import { inventorOf } from '../../services/hall';
import type { HallEntry } from '../../types/hall';
import { DIALOG_ATTR, toBody } from '../ui/dialogLayer';
import { ReportButton } from '../ui/ReportButton';

interface HallHeroViewProps {
  entries: readonly HallEntry[];
  index: number;
  onIndex: (index: number) => void;
  onClose: () => void;
}

/**
 * 🔍 One hero of the hall, big: the picture fills most of the screen, with its name, animals, powers and the inventor's
 * nickname. Arrows (and the keyboard's arrow keys) move to the next / previous hero; Escape or a tap outside closes.
 * Other children's heroes get "🚩 דיווח" (the owner can take a hero out of the hall from the report).
 */
export function HallHeroView({ entries, index, onIndex, onClose }: HallHeroViewProps) {
  const t = useT();
  const lang = useLang();
  const entry = entries[index];
  const count = entries.length;
  const go = (step: number) => onIndex((index + step + count) % count);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      // Reading direction: in Hebrew the next hero is on the left.
      const rtl = document.documentElement.dir === 'rtl';
      if (e.key === 'ArrowLeft') onIndex((index + (rtl ? 1 : -1) + count) % count);
      if (e.key === 'ArrowRight') onIndex((index + (rtl ? -1 : 1) + count) % count);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, count, onIndex, onClose]);

  if (!entry) return null;
  const { hero } = entry;
  const arrow = 'absolute top-1/2 z-10 grid size-12 -translate-y-1/2 place-items-center rounded-full border-[3px] border-lab-ink bg-white shadow-[0_3px_0_#1e1b4b] sm:size-14';

  return toBody(
    <motion.div
      {...DIALOG_ATTR}
      className="fixed inset-0 z-50 flex items-center justify-center bg-lab-ink/75 p-3 backdrop-blur-sm sm:p-6"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="hall-hero-name"
        initial={{ scale: 0.85, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 24 }}
        onClick={(e) => e.stopPropagation()}
        // Always fits the screen – never a scroll: the picture is the part that gives way (it shrinks when there is more text).
        className="card-comic relative flex max-h-full w-full max-w-xl flex-col items-center gap-2 overflow-hidden border-amber-400 p-3 text-center sm:gap-3 sm:p-5"
      >
        {/* The title row: the name in the middle, the close button in its own corner (never over the picture). */}
        <div className="flex w-full shrink-0 items-center gap-2">
          <span className="size-12 shrink-0" aria-hidden />
          <h2 id="hall-hero-name" className="font-display min-w-0 flex-1 text-xl leading-tight font-black text-balance break-words sm:text-4xl">
            {hero.name}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('hall.close')}
            className="grid size-12 shrink-0 place-items-center rounded-full border-[3px] border-lab-ink bg-white shadow-[0_3px_0_#1e1b4b]"
          >
            <X className="size-6" aria-hidden />
          </button>
        </div>

        {/* The picture's box: as tall as the card's width (up to 62% of the screen), and it SHRINKS when the text below
            needs the room – the picture stays square inside it. */}
        <div className="relative min-h-0 w-full shrink basis-[min(calc(100vw-3rem),62dvh,34rem)]">
          <motion.img
            key={entry.id}
            src={entry.picture}
            alt={hero.name}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="absolute inset-y-0 left-1/2 aspect-square h-full max-w-full -translate-x-1/2 rounded-2xl border-[3px] border-lab-ink bg-white object-cover"
          />
          {count > 1 && (
            <>
              {/* Logical sides: "previous" on the start side, "next" on the end side (the arrows flip in English). */}
              <button type="button" onClick={() => go(-1)} aria-label={t('hall.prev')} className={`${arrow} -start-2 sm:-start-4`}>
                <ChevronRight className="size-7 ltr:-scale-x-100" aria-hidden />
              </button>
              <button type="button" onClick={() => go(1)} aria-label={t('hall.next')} className={`${arrow} -end-2 sm:-end-4`}>
                <ChevronLeft className="size-7 ltr:-scale-x-100" aria-hidden />
              </button>
            </>
          )}
        </div>

        <p className="shrink-0 text-sm font-bold sm:text-lg">
          {hero.animals[0].emoji} {animalName(hero.animals[0], lang)} ➕ {hero.animals[1].emoji} {animalName(hero.animals[1], lang)}
        </p>

        {hero.powers.length > 0 && (
          <ul className="flex shrink-0 flex-wrap justify-center gap-1.5 sm:gap-2" aria-label={t('hall.powers')}>
            {hero.powers.map((p) => (
              <li key={p} className="rounded-full border-2 border-lab-ink bg-lab-yellow px-2.5 py-0.5 text-xs font-bold sm:px-3 sm:py-1 sm:text-base">
                ⚡ {heroItemName(p, 'power', lang)}
              </li>
            ))}
          </ul>
        )}

        {/* who made it · which hero of the hall · report – one row */}
        <div className="flex w-full shrink-0 flex-wrap items-center justify-center gap-2">
          <p className="rounded-full bg-lab-mist px-3 py-1 text-sm font-bold sm:px-4 sm:text-base">
            {entry.mine ? `⭐ ${t('hall.yours')}` : t('hall.by', { who: inventorOf(entry, t) })}
          </p>
          {count > 1 && (
            <p className="text-sm font-semibold text-lab-ink/60" aria-live="polite">
              {index + 1} / {count}
            </p>
          )}
          {!entry.mine && <ReportButton key={entry.id} getReport={() => ({ what: 'hall', name: hero.name, entry: entry.id })} />}
        </div>
      </motion.div>
    </motion.div>,
  );
}
