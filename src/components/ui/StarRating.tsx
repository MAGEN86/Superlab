import { motion } from 'framer-motion';
import { Star } from 'lucide-react';
import { useT } from '../../hooks/useLang';

interface StarRatingProps {
  emoji: string;
  label: string;
  value: number;
}

/** Read-only 1–5 star meter with emoji label (stars fill from the start side = right in RTL). */
export function StarRating({ emoji, label, value }: StarRatingProps) {
  const t = useT();
  return (
    <div className="flex items-center justify-between gap-3" aria-label={t('common.stars', { label, value })}>
      <span className="flex items-center gap-2 text-lg font-bold">
        <span className="text-2xl" aria-hidden>
          {emoji}
        </span>
        {label}
      </span>
      <span className="flex gap-1" aria-hidden>
        {[1, 2, 3, 4, 5].map((n) => (
          <motion.span
            key={n}
            initial={{ scale: 0, rotate: -90 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 20, delay: 0.1 * n }}
          >
            <Star
              className={`size-6 sm:size-7 ${n <= value ? 'fill-lab-yellow text-lab-orange' : 'fill-lab-ink/10 text-lab-ink/20'}`}
              strokeWidth={2.5}
            />
          </motion.span>
        ))}
      </span>
    </div>
  );
}
