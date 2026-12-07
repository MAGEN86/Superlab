import { motion } from 'framer-motion';
import { Check, X } from 'lucide-react';
import { playSound } from '../../services/sound';
import { useT } from '../../hooks/useLang';

interface ChipProps {
  emoji: string;
  label: string;
  selected: boolean;
  onToggle: () => void;
  /** Shows a small remove "x" (for free-text items). */
  onRemove?: () => void;
  /** Can't be picked right now (e.g. the limit of 3 is reached). */
  disabled?: boolean;
}

/**
 * Toggle chip with emoji + label, filling its grid cell. Selected = purple fill + a ✓ badge in the corner.
 * Its size NEVER changes when picked (no scale, no extra icon in the row), so nothing jumps or wraps.
 */
export function Chip({ emoji, label, selected, onToggle, onRemove, disabled = false }: ChipProps) {
  const t = useT();
  return (
    <div className="relative h-full">
      <motion.button
        type="button"
        aria-pressed={selected}
        disabled={disabled}
        onClick={() => {
          playSound(selected ? 'unpop' : 'pop');
          onToggle();
        }}
        whileTap={disabled ? undefined : { scale: 0.95 }}
        transition={{ type: 'spring', stiffness: 300, damping: 20 }}
        className={`flex h-full disabled:opacity-40 min-h-12 w-full items-center gap-2 rounded-2xl border-[3px] px-3 py-1.5 text-start text-sm font-bold leading-tight shadow-pop-sm transition-colors max-sm:ltr:gap-1.5 max-sm:ltr:px-2 max-sm:ltr:text-[13px] sm:min-h-[52px] sm:text-base ${
          selected ? 'border-lab-ink bg-lab-purple text-white' : 'border-lab-ink/40 bg-white text-lab-ink hover:bg-lab-cream'
        } ${onRemove ? 'pe-10' : ''}`}
      >
        <span className="shrink-0 text-2xl leading-none max-sm:ltr:text-xl" aria-hidden>
          {emoji}
        </span>
        <span className="min-w-0">{label}</span>
      </motion.button>
      {selected && !onRemove && (
        <span className="pointer-events-none absolute -top-2 -end-2 flex size-6 items-center justify-center rounded-full border-2 border-white bg-lab-yellow text-lab-ink shadow" aria-hidden>
          <Check className="size-4" strokeWidth={3} />
        </span>
      )}
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={t('common.remove', { label })}
          className="absolute end-1 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full bg-lab-ink/10 text-current hover:bg-lab-pink hover:text-white"
        >
          <X className="size-4" strokeWidth={3} aria-hidden />
        </button>
      )}
    </div>
  );
}
