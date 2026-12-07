import { motion } from 'framer-motion';
import { ArrowLeftRight, Check } from 'lucide-react';
import { useState } from 'react';
import { visibleAnimals } from '../../data/catalog';
import { CUSTOM_ANIMAL_EMOJI } from '../../data/options';
import type { AnimalChoice, FusionLayout } from '../../types/hero';
import { playSound } from '../../services/sound';
import { Flask } from './Flask';
import { PartIcon, type BodyPart } from './PartIcon';
import { useLang, useT } from '../../hooks/useLang';
import { animalName } from '../../i18n/options';

export type AnimalSlots = [AnimalChoice | null, AnimalChoice | null];

interface AnimalGridProps {
  value: AnimalSlots;
  onChange: (next: AnimalSlots) => void;
  /** Who gives the head and who the body (chosen right on the flasks). */
  layout: FusionLayout;
  onLayoutChange: (next: FusionLayout) => void;
  /** The dice between the flasks: pick two random animals. */
  onSurprise: () => void;
}

/**
 * A grid of animals + a floating tray with two flasks. Tapping an animal fills the active flask (the first empty
 * one; when both are full, the older pick is replaced – the flasks take turns); tapping a filled flask empties it.
 * The active flask glows, so the child sees where the next animal goes.
 */
export function AnimalGrid({ value, onChange, layout, onLayoutChange, onSurprise }: AnimalGridProps) {
  const t = useT();
  const lang = useLang();
  const [first, second] = value;
  const [customOpen, setCustomOpen] = useState(false);
  const [customText, setCustomText] = useState('');
  /** The flask filled most recently (the dice fills both: flask 2 counts as the last). */
  const [lastFilled, setLastFilled] = useState<0 | 1>(1);
  /**
   * The flask the next tapped animal goes into: the first empty one; when both are full, the OTHER one than the
   * last filled – so from the 3rd tap on, the flasks are replaced in turn (1, 2, 1, 2 …), always the older pick.
   */
  const activeSlot: 0 | 1 = first === null ? 0 : second === null ? 1 : lastFilled === 0 ? 1 : 0;

  const place = (animal: AnimalChoice) => {
    // Tapping an already-chosen animal removes it.
    if (first?.id === animal.id && first.nameHe === animal.nameHe) return onChange([null, second]);
    if (second?.id === animal.id && second.nameHe === animal.nameHe) return onChange([first, null]);
    setLastFilled(activeSlot);
    onChange(activeSlot === 0 ? [animal, second] : [first, animal]);
  };

  const addCustom = () => {
    const text = customText.trim();
    if (!text) return;
    place({ id: 'custom', nameHe: text, emoji: CUSTOM_ANIMAL_EMOJI });
    setCustomText('');
    setCustomOpen(false);
  };

  /** Which part this flask's animal gives: the head, the body, or null when the AI decides. */
  const partOf = (index: 0 | 1): BodyPart | null => {
    if (layout === 'free') return null;
    return (layout === 'top-bottom') === (index === 0) ? 'head' : 'body';
  };

  /**
   * A lab flask: the chosen animal floats in the colored liquid; empty = a faint paw print waiting.
   * A picture badge on its corner ALWAYS shows its part (a creature with the head or the body lit), even before an
   * animal is chosen – readable without reading.
   */
  const slot = (animal: AnimalChoice | null, index: 0 | 1) => {
    const part = partOf(index);
    const tone = index === 0 ? 'cyan' : 'pink';
    return (
      <button
        type="button"
        onClick={() => animal && onChange(index === 0 ? [null, second] : [first, null])}
        aria-label={
          (animal ? t('common.remove', { label: animalName(animal, lang) }) : t('animal.slotEmpty', { n: index + 1 })) + (part ? ` (${t(`animal.${part}`)})` : '')
        }
        className="relative flex w-28 shrink-0 flex-col items-center gap-0.5 sm:w-32"
      >
        <Flask emoji={animal?.emoji ?? null} tone={tone} active={activeSlot === index} small />
        {/*
          The head / body badge sits in the empty corner beside the flask's narrow neck, on the tray's OUTER side
          (right flask → right corner, left flask → left corner): it never covers the liquid or the animal.
        */}
        {part && (
          <motion.span
            key={`part-${index}`} // stays mounted on ⇄: the icon's liquid flows instead of the badge popping in again
            initial={{ scale: 0.4, rotate: -20, opacity: 0 }}
            animate={{ scale: 1, rotate: 0, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 420, damping: 18 }}
            className={`absolute top-0 block size-10 overflow-hidden rounded-full bg-white shadow-md ring-2 sm:size-11 ${index === 0 ? 'start-0' : 'end-0'} ${
              tone === 'cyan' ? 'ring-cyan-400/70' : 'ring-pink-400/70'
            }`}
            aria-hidden
          >
            <PartIcon part={part} tone={tone} />
          </motion.span>
        )}
        {/* Fixed width and two-line height: a long name wraps (at most 2 lines) instead of resizing the tray. */}
        <span
          className={`line-clamp-2 flex h-6 w-full items-center justify-center text-center text-[11px] leading-3 font-black break-words sm:h-8 sm:text-[13px] sm:leading-4 ${animal ? '' : 'text-lab-ink/50'}`}
          dir="auto"
        >
          {animal ? animalName(animal, lang) : t('animal.slot', { n: index + 1 })}
        </span>
      </button>
    );
  };

  const swap = () => {
    playSound('whoosh');
    onLayoutChange(layout === 'top-bottom' ? 'bottom-top' : 'top-bottom');
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 sm:gap-3 lg:grid-cols-8">
        {visibleAnimals().map((animal) => {
          const picked = first?.id === animal.id || second?.id === animal.id;
          return (
            <motion.button
              key={animal.id}
              type="button"
              aria-pressed={picked}
              onClick={() => {
                playSound('pop');
                place(animal);
              }}
              whileTap={{ scale: 0.9 }}
              transition={{ type: 'spring', stiffness: 300, damping: 20 }}
              className={`relative flex min-h-[84px] flex-col items-center justify-center gap-1 rounded-2xl border-[3px] text-sm font-bold ${
                picked ? 'border-lab-ink bg-lab-yellow' : 'border-transparent bg-white shadow-sm hover:border-lab-ink/30'
              }`}
            >
              <span className="text-4xl leading-none" aria-hidden>
                {animal.emoji}
              </span>
              {/* English names are longer (Kangaroo, Crocodile): one smaller size for all of them on phones keeps every tile alike.
                  A very long Hebrew name (ברונטוזאורוס) gets the same smaller size so it stays inside its tile. */}
              <span
                className={`max-w-full text-center leading-tight ${lang === 'en' || animalName(animal, lang).length > 10 ? 'text-xs sm:text-sm' : ''}`}
              >
                {animalName(animal, lang)}
              </span>
              {picked && (
                <span className="absolute -top-2 -end-2 rounded-full bg-lab-purple p-0.5 text-white">
                  <Check className="size-4" strokeWidth={3} aria-hidden />
                </span>
              )}
            </motion.button>
          );
        })}
        <button
          type="button"
          onClick={() => setCustomOpen((o) => !o)}
          aria-expanded={customOpen}
          className="flex min-h-[84px] flex-col items-center justify-center gap-1 rounded-2xl border-[3px] border-dashed border-lab-ink/40 bg-white text-sm font-bold hover:bg-lab-cream"
        >
          <span className="text-3xl leading-none" aria-hidden>
            ✏️
          </span>
          {t('animal.other')}
        </button>
      </div>

      {customOpen && (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            addCustom();
          }}
        >
          <input
            className="input-kid"
            placeholder={t('animal.otherPlaceholder')}
            value={customText}
            maxLength={20}
            onChange={(e) => setCustomText(e.target.value)}
            aria-label={t('animal.other')}
            autoFocus
          />
          <button type="submit" disabled={!customText.trim()} className="btn-3d shrink-0 bg-lab-green text-white">
            {t('creator.add')}
          </button>
        </form>
      )}

      {/*
        The flask tray: LAST in the page but sticky, so it floats at the bottom of the screen (just above the
        "הבא" bar) while the child scrolls the animals – the chosen pair and head / body stay in view.
      */}
      <div className="sticky bottom-[calc(max(0.5rem,env(safe-area-inset-bottom))+4.75rem)] z-20 flex justify-center sm:bottom-[calc(max(0.5rem,env(safe-area-inset-bottom))+5.25rem)]">
        {/* A FIXED size: slots and the middle column have fixed widths, so no animal or name ever resizes or moves it. */}
        <div className="flex items-center gap-3 rounded-3xl border-[3px] border-lab-ink/15 bg-white/90 px-3 pt-1.5 pb-0.5 shadow-soft backdrop-blur sm:gap-5 sm:px-5">
          {slot(first, 0)}
          {/*
            Between the flasks: swap (head ⇄ body – works even before the animals are chosen, like the badges) and the
            dice (two random animals). Fixed sizes – nothing moves.
          */}
          <div className="flex w-12 shrink-0 flex-col items-center gap-1">
            <motion.button
              type="button"
              onClick={swap}
              whileTap={{ rotate: 180, scale: 0.9 }}
              aria-label={t('animal.swap')}
              title={t('animal.swap')}
              className="flex size-11 items-center justify-center rounded-full border-[3px] border-lab-ink bg-lab-purple text-white shadow-pop-sm"
            >
              <ArrowLeftRight className="size-6" strokeWidth={3} aria-hidden />
            </motion.button>
            {/* A small plain dice (no colored disc); it spins on tap (transform only – the layout never changes). */}
            <motion.button
              type="button"
              onClick={() => {
                setLastFilled(1); // both new: the next tap replaces flask 1, then 2 …
                onSurprise();
              }}
              whileTap={{ rotate: 360, scale: 0.85 }}
              transition={{ type: 'spring', stiffness: 260, damping: 14 }}
              aria-label={t('animal.surprise')}
              title={t('animal.surpriseShort')}
              className="flex size-10 items-center justify-center rounded-full text-2xl opacity-80 hover:opacity-100"
            >
              <span aria-hidden>🎲</span>
            </motion.button>
          </div>
          {slot(second, 1)}
        </div>
      </div>
    </div>
  );
}

