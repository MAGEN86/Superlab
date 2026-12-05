import { motion, useReducedMotion } from 'framer-motion';
import { useId } from 'react';

interface FlaskProps {
  /** The chosen animal's emoji, or null = empty (a faint paw print waits inside). */
  emoji: string | null;
  /** Liquid color. */
  tone: 'cyan' | 'pink';
  /** The flask that the next tapped animal goes into. */
  active: boolean;
  /** The compact size used in the floating tray. */
  small?: boolean;
}

const TONES = {
  cyan: { top: '#67e8f9', bottom: '#0891b2', glow: 'rgb(34 211 238 / 0.45)' },
  pink: { top: '#f9a8d4', bottom: '#db2777', glow: 'rgb(236 72 153 / 0.45)' },
} as const;

// Erlenmeyer flask (viewBox 0 0 100 120): neck on top, wide rounded base.
const BODY = 'M40 18 V44 L13 95 Q8 106 20 110 H80 Q92 106 87 95 L60 44 V18 Z';

/** A glass lab flask (SVG) with colored liquid; the animal floats in it. */
export function Flask({ emoji, tone, active, small = false }: FlaskProps) {
  const id = useId().replace(/:/g, '');
  const reduceMotion = useReducedMotion();
  const c = TONES[tone];
  const level = emoji ? 52 : 92; // liquid surface y (lower = fuller)

  return (
    <span className={`relative block ${small ? 'h-16 w-[3.35rem] sm:h-20 sm:w-[4.2rem]' : 'h-28 w-24 sm:h-32 sm:w-28'}`} style={active ? { filter: `drop-shadow(0 0 10px ${c.glow})` } : undefined}>
      <svg viewBox="0 0 100 120" className="absolute inset-0 size-full overflow-visible" aria-hidden>
        <defs>
          <clipPath id={`clip-${id}`}>
            <path d={BODY} />
          </clipPath>
          <linearGradient id={`liquid-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={c.top} />
            <stop offset="1" stopColor={c.bottom} />
          </linearGradient>
          <linearGradient id={`glass-${id}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#ffffff" stopOpacity="0.95" />
            <stop offset="1" stopColor="#e0f2fe" stopOpacity="0.8" />
          </linearGradient>
        </defs>

        {/* glass */}
        <path d={BODY} fill={`url(#glass-${id})`} />

        {/* liquid with a gentle wave on top */}
        <g clipPath={`url(#clip-${id})`}>
          <motion.g initial={false} animate={{ y: level }} transition={{ type: 'spring', stiffness: 90, damping: 16 }}>
            <motion.path
              d="M-20 6 Q0 0 20 6 T60 6 T100 6 T140 6 V80 H-20 Z"
              fill={`url(#liquid-${id})`}
              animate={reduceMotion ? undefined : { x: [0, -40] }}
              transition={{ duration: 3, repeat: Infinity, ease: 'linear' }}
            />
          </motion.g>
          {/* bubbles */}
          {emoji &&
            !reduceMotion &&
            [30, 55, 70].map((x, i) => (
              <motion.circle
                key={x}
                cx={x}
                r={i === 1 ? 2.5 : 1.8}
                fill="white"
                fillOpacity="0.8"
                initial={{ cy: 104, opacity: 0 }}
                animate={{ cy: [104, 60], opacity: [0, 1, 0] }}
                transition={{ duration: 2.2, repeat: Infinity, delay: i * 0.7, ease: 'easeOut' }}
              />
            ))}
        </g>

        {/* glint + outline + rim */}
        <path d="M44 24 V46 L22 90" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeOpacity="0.9" />
        <path d={BODY} fill="none" stroke={active ? '#7c3aed' : '#1e1b4b'} strokeWidth="3.5" strokeLinejoin="round" />
        <rect x="35" y="10" width="30" height="9" rx="3" fill="white" stroke={active ? '#7c3aed' : '#1e1b4b'} strokeWidth="3.5" />
      </svg>

      {/* the animal, floating in the liquid */}
      <span className="absolute inset-x-0 bottom-[14%] flex justify-center">
        {/* Keyed: a new animal remounts with its entrance animation (no exit step – it could get stuck). */}
          <motion.span
            key={emoji ?? 'empty'}
            initial={{ y: 16, opacity: 0, scale: 0.6 }}
            animate={emoji && !reduceMotion ? { y: [0, -4, 0], opacity: 1, scale: 1 } : { y: 0, opacity: 1, scale: 1 }}
            transition={emoji && !reduceMotion ? { y: { duration: 2.4, repeat: Infinity, ease: 'easeInOut' }, default: { type: 'spring', stiffness: 300, damping: 20 } } : { type: 'spring', stiffness: 300, damping: 20 }}
            className={
              emoji
                ? `${small ? 'text-2xl sm:text-3xl' : 'text-4xl sm:text-5xl'} leading-none drop-shadow`
                : `${small ? 'text-lg sm:text-xl' : 'text-2xl sm:text-3xl'} leading-none opacity-30 grayscale`
            }
            aria-hidden
          >
            {emoji ?? '🐾'}
          </motion.span>
      </span>
    </span>
  );
}
