import { motion, useReducedMotion } from 'framer-motion';
import { useMemo } from 'react';

const PIECES = ['⭐', '✨', '🎉', '💥', '🌟', '🎊'];
const COLORS = ['#facc15', '#ec4899', '#7c3aed', '#38bdf8', '#22c55e', '#fb923c'];

/** One-shot celebration burst over its (relative) parent. Decorative only. */
export function Confetti({ count = 22 }: { count?: number }) {
  const reduceMotion = useReducedMotion();
  const pieces = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const angle = (i / count) * Math.PI * 2;
        const dist = 38 + ((i * 37) % 22);
        return {
          id: i,
          x: Math.cos(angle) * dist,
          y: Math.sin(angle) * dist,
          rotate: ((i * 73) % 360) - 180,
          emoji: i % 3 === 0 ? PIECES[i % PIECES.length] : null,
          color: COLORS[i % COLORS.length],
          delay: (i % 5) * 0.04,
        };
      }),
    [count],
  );
  if (reduceMotion) return null;
  return (
    <div className="pointer-events-none absolute inset-0 overflow-visible" aria-hidden>
      {pieces.map((p) => (
        <motion.span
          key={p.id}
          className="absolute start-1/2 top-1/2 text-2xl sm:text-3xl"
          initial={{ x: 0, y: 0, scale: 0, opacity: 1, rotate: 0 }}
          animate={{ x: `${p.x}vmin`, y: `${p.y}vmin`, scale: [0, 1.2, 1], opacity: [1, 1, 0], rotate: p.rotate }}
          transition={{ duration: 1.6, delay: 0.25 + p.delay, ease: 'easeOut' }}
        >
          {p.emoji ?? <span className="block size-3 rounded-sm sm:size-4" style={{ background: p.color }} />}
        </motion.span>
      ))}
    </div>
  );
}
