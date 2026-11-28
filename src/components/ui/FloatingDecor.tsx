import { motion, useReducedMotion } from 'framer-motion';

const ITEMS = [
  { e: '⭐', x: '6%', y: '18%', s: 2.2, d: 9 },
  { e: '🧪', x: '90%', y: '14%', s: 2.6, d: 11 },
  { e: '⚡', x: '14%', y: '70%', s: 2.4, d: 8 },
  { e: '🐾', x: '82%', y: '62%', s: 2.2, d: 12 },
  { e: '✨', x: '48%', y: '88%', s: 2, d: 7 },
  { e: '🦸', x: '94%', y: '86%', s: 2.6, d: 13 },
  { e: '💥', x: '3%', y: '44%', s: 2, d: 10 },
  { e: '🌈', x: '70%', y: '32%', s: 2.4, d: 14 },
];

/** Soft floating emojis behind the whole app (decorative, ignores pointer, respects reduced motion). */
export function FloatingDecor() {
  const reduceMotion = useReducedMotion();
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden>
      {ITEMS.map((it, i) => (
        <motion.span
          key={i}
          className="absolute select-none opacity-[0.16]"
          style={{ left: it.x, top: it.y, fontSize: `${it.s}rem` }}
          animate={reduceMotion ? undefined : { y: [0, -24, 0], rotate: [0, i % 2 ? 12 : -12, 0] }}
          transition={{ duration: it.d, repeat: Infinity, ease: 'easeInOut' }}
        >
          {it.e}
        </motion.span>
      ))}
    </div>
  );
}
