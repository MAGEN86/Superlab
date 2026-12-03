import { motion } from 'framer-motion';
import { ArrowLeftRight, Check } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { visibleAnimals } from '../../data/catalog';
import { CUSTOM_ANIMAL_EMOJI } from '../../data/options';
import type { AnimalChoice, FusionLayout } from '../../types/hero';
import { playSound } from '../../services/sound';
import { Flask } from './Flask';

export type AnimalSlots = [AnimalChoice | null, AnimalChoice | null];

interface AnimalGridProps {
  value: AnimalSlots;
  onChange: (next: AnimalSlots) => void;
  /** Who gives the head and who the body (chosen right on the flasks). */
  layout: FusionLayout;
  onLayoutChange: (next: FusionLayout) => void;
  /** Shown right under the two flasks (surprise button) – not at the end of the long list. */
  children?: ReactNode;
}

/**
 * Two big slots + one grid of animals. Tapping an animal fills the active slot
 * (the first empty one by default); tapping a filled slot empties it.
 */
export function AnimalGrid({ value, onChange, layout, onLayoutChange, children }: AnimalGridProps) {
  const [first, second] = value;
  const [customOpen, setCustomOpen] = useState(false);
  const [customText, setCustomText] = useState('');
  const activeSlot: 0 | 1 | null = first === null ? 0 : second === null ? 1 : null;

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

  const ready = Boolean(first && second);
  /** "ראש" / "גוף" of each flask (or "?" when the AI decides). */
  const roleOf = (index: 0 | 1) => {
    if (layout === 'free') return { emoji: '🎲', text: 'ה-AI יחליט' };
    const head = (layout === 'top-bottom') === (index === 0);
    return head ? { emoji: '⬆️', text: 'ראש' } : { emoji: '⬇️', text: 'גוף' };
  };

  /** A lab flask: the chosen animal floats in the colored liquid; empty = a faint paw print waiting. Above it: its role. */
  const slot = (animal: AnimalChoice | null, index: 0 | 1) => {
    const role = roleOf(index);
    return (
      <div className="flex flex-col items-center gap-1">
        {ready ? (
          <motion.span
            key={`${layout}-${index}`}
            initial={{ y: -6, opacity: 0, scale: 0.8 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            transition={{ type: 'spring', stiffness: 400, damping: 22 }}
            className={`rounded-full px-3 py-0.5 text-sm font-black ${
              layout === 'free' ? 'bg-lab-ink/10 text-lab-ink/70' : role.text === 'ראש' ? 'bg-lab-purple text-white' : 'bg-lab-yellow text-lab-ink'
            }`}
          >
            <span aria-hidden>{role.emoji}</span> {role.text}
          </motion.span>
        ) : (
          <span className="h-6" aria-hidden />
        )}
        <button
          type="button"
          onClick={() => animal && onChange(index === 0 ? [null, second] : [first, null])}
          aria-label={animal ? `הסר את ${animal.nameHe}${ready && layout !== 'free' ? ` (${role.text})` : ''}` : `חיה ${index + 1} – עוד לא נבחרה`}
          className="flex flex-col items-center gap-1"
        >
          <Flask emoji={animal?.emoji ?? null} tone={index === 0 ? 'cyan' : 'pink'} active={activeSlot === index} />
          <span className={`max-w-[7rem] truncate text-sm font-black ${animal ? '' : 'text-lab-ink/50'}`}>{animal?.nameHe ?? `חיה ${index + 1}`}</span>
        </button>
      </div>
    );
  };

  const swap = () => {
    playSound('whoosh');
    onLayoutChange(layout === 'top-bottom' ? 'bottom-top' : 'top-bottom');
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col items-center gap-3">
        <div className="flex items-center justify-center gap-3 sm:gap-6">
          {slot(first, 0)}
          {/* Between the flasks: "+" until both are chosen, then a swap button (who is the head / the body). */}
          {ready && layout !== 'free' ? (
            <motion.button
              type="button"
              onClick={swap}
              whileTap={{ rotate: 180, scale: 0.9 }}
              aria-label="להחליף בין הראש לגוף"
              title="להחליף בין הראש לגוף"
              className="flex size-12 items-center justify-center rounded-full border-[3px] border-lab-ink bg-lab-purple text-white shadow-pop-sm"
            >
              <ArrowLeftRight className="size-6" strokeWidth={3} aria-hidden />
            </motion.button>
          ) : (
            <span className="flex size-9 items-center justify-center rounded-full bg-lab-purple text-2xl font-black text-white shadow-pop-sm" aria-hidden>
              +
            </span>
          )}
          {slot(second, 1)}
        </div>
        {ready && (
          <button
            type="button"
            aria-pressed={layout === 'free'}
            onClick={() => {
              playSound('pop');
              onLayoutChange(layout === 'free' ? 'top-bottom' : 'free');
            }}
            className={`flex min-h-11 items-center gap-2 rounded-full border-2 px-4 text-sm font-bold ${
              layout === 'free' ? 'border-lab-purple bg-lab-purple text-white' : 'border-lab-ink/20 bg-white text-lab-ink/70 hover:bg-lab-mist'
            }`}
          >
            <span aria-hidden>🎲</span> ה-AI יחליט מי ראש ומי גוף
          </button>
        )}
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
