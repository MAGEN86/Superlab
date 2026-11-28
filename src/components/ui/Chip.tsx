import { motion } from 'framer-motion';
import { Check, X } from 'lucide-react';
import { playSound } from '../../services/sound';

interface ChipProps {
  emoji: string;
  label: string;
  selected: boolean;
  onToggle: () => void;
  /** Shows a small remove "x" (for free-text items). */
  onRemove?: () => void;
}

/** Big toggle chip with emoji + label; selected = purple fill, yellow ring, scale and checkmark. */
export function Chip({ emoji, label, selected, onToggle, onRemove }: ChipProps) {
  return (
    <motion.div layout className="relative">
      <motion.button
        type="button"
        aria-pressed={selected}
        onClick={() => {
          playSound(selected ? 'unpop' : 'pop');
          onToggle();
        }}
        whileTap={{ scale: 0.95 }}
        animate={{ scale: selected ? 1.05 : 1 }}
        transition={{ type: 'spring', stiffness: 300, damping: 20 }}
        className={`flex min-h-[52px] items-center gap-2 rounded-2xl border-[3px] px-4 text-base font-bold shadow-pop-sm sm:text-lg ${
          selected
            ? 'border-lab-ink bg-lab-purple text-white ring-4 ring-lab-yellow'
            : 'border-lab-ink/60 bg-white text-lab-ink hover:bg-lab-cream'
        } ${onRemove ? 'pe-10' : ''}`}
      >
        <span className="text-2xl leading-none" aria-hidden>
          {emoji}
        </span>
        <span>{label}</span>
        {selected && <Check className="size-5 shrink-0" strokeWidth={3} aria-hidden />}
      </motion.button>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`הסר את ${label}`}
          className="absolute end-1 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full bg-lab-ink/10 text-current hover:bg-lab-pink hover:text-white"
        >
          <X className="size-4" strokeWidth={3} aria-hidden />
        </button>
      )}
    </motion.div>
  );
}
