import { motion } from 'framer-motion';
import { Check } from 'lucide-react';
import { ANIMALS, CUSTOM_ANIMAL_EMOJI } from '../../data/options';
import type { AnimalChoice } from '../../types/hero';

interface AnimalPickerProps {
  slotLabel: string;
  slotEmoji: string;
  value: AnimalChoice | null;
  /** Animal already picked in the other slot – shown dimmed so kids pick two different ones. */
  otherId?: string;
  onChange: (animal: AnimalChoice | null) => void;
}

/** One animal slot: fast horizontal emoji carousel + free-text field. */
export function AnimalPicker({ slotLabel, slotEmoji, value, otherId, onChange }: AnimalPickerProps) {
  const customText = value?.id === 'custom' ? value.nameHe : '';

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2 text-lg font-bold">
        <span className="text-2xl" aria-hidden>
          {slotEmoji}
        </span>
        {slotLabel}
        {value && (
          <span className="rounded-full bg-lab-yellow px-3 py-0.5 text-base">
            {value.emoji} {value.nameHe}
          </span>
        )}
      </div>

      <div
        className="no-scrollbar -mx-1 flex snap-x gap-3 overflow-x-auto px-1 py-2"
        role="listbox"
        aria-label={`בחירת ${slotLabel}`}
      >
        {ANIMALS.map((animal) => {
          const selected = value?.id === animal.id;
          const takenByOther = otherId === animal.id;
          return (
            <motion.button
              key={animal.id}
              type="button"
              role="option"
              aria-selected={selected}
              onClick={() => onChange(selected ? null : animal)}
              whileTap={{ scale: 0.9 }}
              animate={{ scale: selected ? 1.08 : 1 }}
              transition={{ type: 'spring', stiffness: 300, damping: 20 }}
              className={`relative flex min-h-[88px] w-[80px] shrink-0 snap-start flex-col items-center justify-center gap-1 rounded-2xl border-[3px] text-sm font-bold ${
                selected
                  ? 'border-lab-ink bg-lab-yellow ring-4 ring-lab-purple'
                  : 'border-lab-ink/40 bg-white hover:bg-lab-cream'
              } ${takenByOther ? 'opacity-40' : ''}`}
            >
              <span className="text-4xl leading-none" aria-hidden>
                {animal.emoji}
              </span>
              {animal.nameHe}
              {selected && (
                <span className="absolute -top-2 -end-2 rounded-full bg-lab-purple p-0.5 text-white">
                  <Check className="size-4" strokeWidth={3} aria-hidden />
                </span>
              )}
            </motion.button>
          );
        })}
      </div>

      <label className="flex items-center gap-2">
        <span className="text-2xl" aria-hidden>
          ✏️
        </span>
        <span className="sr-only">{`או כתבו חיה אחרת עבור ${slotLabel}`}</span>
        <input
          className="input-kid"
          placeholder="או כתבו חיה אחרת... (למשל: חילזון)"
          value={customText}
          maxLength={20}
          onChange={(e) => {
            const text = e.target.value;
            onChange(text.trim() ? { id: 'custom', nameHe: text, emoji: CUSTOM_ANIMAL_EMOJI } : null);
          }}
        />
      </label>
    </div>
  );
}
