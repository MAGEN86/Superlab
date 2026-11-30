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
  /** Shown right under the two slots (surprise button, head / body choice) – not at the end of the long list. */
  children?: ReactNode;
}

/**
 * Two big slots + one grid of animals. Tapping an animal fills the active slot
 * (the first empty one by default); tapping a filled slot empties it.
 */
export function AnimalGrid({ value, onChange, children }: AnimalGridProps) {
  const [first, second] = value;
  const [customOpen, setCustomOpen] = useState(false);
  const [customText, setCustomText] = useState('');
  const activeSlot: 0 | 1 | null = first === null ? 0 : second === null ? 1 : null;

  // When the big slots scroll away under the header, a slim pill with the choice slides in instead.
  const slotsRef = useRef<HTMLDivElement>(null);
  const [slotsHidden, setSlotsHidden] = useState(false);
  useEffect(() => {
    const el = slotsRef.current;
    if (!el) return;
    const check = () => {
      const headerH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-h')) || 64;
      setSlotsHidden(el.getBoundingClientRect().bottom < headerH);
    };
    check();
    window.addEventListener('scroll', check, { passive: true });
    window.addEventListener('resize', check);
    return () => {
      window.removeEventListener('scroll', check);
      window.removeEventListener('resize', check);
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

  const slot = (animal: AnimalChoice | null, index: 0 | 1) => (
    <motion.button
      type="button"
      onClick={() => animal && onChange(index === 0 ? [null, second] : [first, null])}
      aria-label={animal ? `הסר את ${animal.nameHe}` : `חיה ${index + 1} – עוד לא נבחרה`}
      animate={{ scale: activeSlot === index ? 1.06 : 1 }}
      transition={{ type: 'spring', stiffness: 300, damping: 20 }}
      className={`relative flex size-20 flex-col items-center justify-center rounded-full border-[4px] sm:size-28 ${
        animal ? 'border-lab-ink bg-lab-yellow shadow-pop' : 'border-dashed border-lab-ink/40 bg-white'
      } ${activeSlot === index ? 'ring-4 ring-lab-purple' : ''}`}
    >
      <AnimatePresence mode="wait">
        <motion.span
          key={animal?.nameHe ?? 'empty'}
          initial={{ scale: 0, rotate: -30 }}
          animate={{ scale: 1, rotate: 0 }}
          exit={{ scale: 0 }}
          transition={{ type: 'spring', stiffness: 300, damping: 20 }}
          className={animal ? 'text-4xl leading-none sm:text-5xl' : 'text-3xl leading-none opacity-30 grayscale sm:text-4xl'}
          aria-hidden
        >
          {/* Empty slot: a soft paw print waiting for an animal (fits inside the circle). */}
          {animal?.emoji ?? '🐾'}
        </motion.span>
      </AnimatePresence>
      <span className={`mt-0.5 max-w-[85%] truncate text-xs font-black sm:text-sm ${animal ? '' : 'text-lab-ink/50'}`}>
        {animal?.nameHe ?? `חיה ${index + 1}`}
      </span>
    </motion.button>
  );

  return (
    <div className="flex flex-col gap-5">
      <div ref={slotsRef} className="flex items-center justify-center gap-4 sm:gap-8">
        {slot(first, 0)}
        <span className="text-3xl font-black text-lab-purple sm:text-4xl" aria-hidden>
          ➕
        </span>
        {slot(second, 1)}
      </div>

      {children}

      {/* Slim reminder of the choice while scrolling through the animals (tap an animal in it to cancel it). */}
      <AnimatePresence>
        {slotsHidden && (
          <motion.div
            initial={{ y: -16, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -16, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            className="fixed inset-x-0 top-[calc(var(--header-h,4rem)+0.5rem)] z-30 flex justify-center px-3"
          >
            <div className="flex items-center gap-1.5 rounded-full border-2 border-lab-neon/70 bg-lab-night/90 p-1 text-white shadow-[0_0_18px_rgb(34_211_238_/_0.35)] backdrop-blur">
              {[first, second].map((animal, i) => (
                <span key={i} className="contents">
                  {i === 1 && (
                    <span className="px-0.5 text-lg font-black text-lab-neon" aria-hidden>
                      +
                    </span>
                  )}
                  {animal ? (
                    <button
                      type="button"
                      onClick={() => onChange(i === 0 ? [null, second] : [first, null])}
                      aria-label={`הסר את ${animal.nameHe}`}
                      className="flex min-h-10 items-center gap-1.5 rounded-full bg-white/10 px-3 text-sm font-bold hover:bg-white/20"
                    >
                      <span className="text-xl leading-none" aria-hidden>
                        {animal.emoji}
                      </span>
                      {animal.nameHe}
                    </button>
                  ) : (
                    <span className="flex min-h-10 items-center gap-1.5 rounded-full border-2 border-dashed border-white/30 px-3 text-sm font-bold text-white/60">
                      <span className="text-xl leading-none opacity-50 grayscale" aria-hidden>
                        🐾
                      </span>
                      חיה {i + 1}
                    </span>
                  )}
                </span>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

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
