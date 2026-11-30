import { AnimatePresence, motion } from 'framer-motion';
import { Check } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { visibleAnimals } from '../../data/catalog';
import { CUSTOM_ANIMAL_EMOJI } from '../../data/options';
import type { AnimalChoice } from '../../types/hero';
import { playSound } from '../../services/sound';

export type AnimalSlots = [AnimalChoice | null, AnimalChoice | null];

interface AnimalGridProps {
  value: AnimalSlots;
  onChange: (next: AnimalSlots) => void;
  /** Shown right under the two flasks (surprise button) – not at the end of the long list. */
  children?: ReactNode;
  /** Tells the parent when the flasks scroll out of view (it then shows the choice in the bottom bar). */
  onFlasksHiddenChange?: (hidden: boolean) => void;
}

/**
 * Two big slots + one grid of animals. Tapping an animal fills the active slot
 * (the first empty one by default); tapping a filled slot empties it.
 */
export function AnimalGrid({ value, onChange, children, onFlasksHiddenChange }: AnimalGridProps) {
  const [first, second] = value;
  const [customOpen, setCustomOpen] = useState(false);
  const [customText, setCustomText] = useState('');
  const activeSlot: 0 | 1 | null = first === null ? 0 : second === null ? 1 : null;

  // When the flasks scroll away under the header, the parent shows the choice in its bottom bar instead.
  const slotsRef = useRef<HTMLDivElement>(null);
  const reportRef = useRef(onFlasksHiddenChange);
  useEffect(() => {
    reportRef.current = onFlasksHiddenChange;
  }, [onFlasksHiddenChange]);
  useEffect(() => {
    const el = slotsRef.current;
    if (!el) return;
    let last: boolean | null = null;
    const check = () => {
      const headerH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-h')) || 64;
      const hidden = el.getBoundingClientRect().bottom < headerH;
      if (hidden !== last) {
        last = hidden;
        reportRef.current?.(hidden);
      }
    };
    check();
    window.addEventListener('scroll', check, { passive: true });
    window.addEventListener('resize', check);
    return () => {
      window.removeEventListener('scroll', check);
      window.removeEventListener('resize', check);
      reportRef.current?.(false);
    };
  }, []);

  const place = (animal: AnimalChoice) => {
    // Tapping an already-chosen animal removes it.
    if (first?.id === animal.id && first.nameHe === animal.nameHe) return onChange([null, second]);
    if (second?.id === animal.id && second.nameHe === animal.nameHe) return onChange([first, null]);
    if (activeSlot === 0) return onChange([animal, second]);
    if (activeSlot === 1) return onChange([first, animal]);
    onChange([first, animal]); // both full → replace the second
  };

  const addCustom = () => {
    const text = customText.trim();
    if (!text) return;
    place({ id: 'custom', nameHe: text, emoji: CUSTOM_ANIMAL_EMOJI });
    setCustomText('');
    setCustomOpen(false);
  };

  /** A lab flask: the chosen animal floats in the colored liquid; empty = a faint paw print waiting. */
  const slot = (animal: AnimalChoice | null, index: 0 | 1) => {
    const active = activeSlot === index;
    const liquid = index === 0 ? 'from-cyan-300/80 to-cyan-500/80' : 'from-pink-300/80 to-pink-500/80';
    return (
      <button
        type="button"
        onClick={() => animal && onChange(index === 0 ? [null, second] : [first, null])}
        aria-label={animal ? `הסר את ${animal.nameHe}` : `חיה ${index + 1} – עוד לא נבחרה`}
        className="group flex flex-col items-center gap-1"
      >
        {/* neck */}
        <span
          className={`h-3 w-9 rounded-t-md border-[3px] border-b-0 sm:h-4 sm:w-11 ${active ? 'border-lab-purple' : 'border-lab-ink/70'}`}
          aria-hidden
        />
        {/* body */}
        <span
          className={`relative -mt-1 flex h-24 w-20 items-center justify-center overflow-hidden rounded-b-[2rem] rounded-t-xl border-[3px] bg-white/70 sm:h-28 sm:w-24 ${
            active ? 'border-lab-purple shadow-[0_0_0_4px_rgb(124_58_237_/_0.2)]' : 'border-lab-ink/70'
          }`}
        >
          <motion.span
            className={`absolute inset-x-0 bottom-0 bg-gradient-to-t ${liquid}`}
            initial={false}
            animate={{ height: animal ? '62%' : '22%' }}
            transition={{ type: 'spring', stiffness: 120, damping: 18 }}
            aria-hidden
          />
          {/* bubbles */}
          {animal && (
            <span className="absolute bottom-3 start-3 size-1.5 animate-ping rounded-full bg-white/80" aria-hidden />
          )}
          <AnimatePresence mode="wait">
            <motion.span
              key={animal?.nameHe ?? 'empty'}
              initial={{ y: 20, opacity: 0, scale: 0.6 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: -10, opacity: 0, scale: 0.6 }}
              transition={{ type: 'spring', stiffness: 300, damping: 20 }}
              className={`relative ${animal ? 'text-4xl sm:text-5xl' : 'text-2xl opacity-30 grayscale sm:text-3xl'} leading-none`}
              aria-hidden
            >
              {animal?.emoji ?? '🐾'}
            </motion.span>
          </AnimatePresence>
        </span>
        <span className={`max-w-[6rem] truncate text-sm font-black ${animal ? '' : 'text-lab-ink/50'}`}>
          {animal?.nameHe ?? `חיה ${index + 1}`}
        </span>
      </button>
    );
  };

  return (
    <div className="flex flex-col gap-5">
      <div ref={slotsRef} className="flex items-end justify-center gap-3 sm:gap-6">
        {slot(first, 0)}
        <span className="mb-12 text-3xl leading-none sm:mb-14 sm:text-4xl" aria-hidden>
          ⚗️
        </span>
        {slot(second, 1)}
      </div>

      {children}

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
              {animal.nameHe}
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
          חיה אחרת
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
            placeholder="איזו חיה? (למשל: חילזון)"
            value={customText}
            maxLength={20}
            onChange={(e) => setCustomText(e.target.value)}
            aria-label="חיה אחרת"
            autoFocus
          />
          <button type="submit" disabled={!customText.trim()} className="btn-3d shrink-0 bg-lab-green text-white">
            הוסף
          </button>
        </form>
      )}
    </div>
  );
}
