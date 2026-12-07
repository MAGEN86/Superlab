import { motion, useReducedMotion } from 'framer-motion';
import { useMemo } from 'react';
import { useT } from '../../hooks/useLang';

/**
 * "Secret lab" atmosphere behind the creator: dark lab, neon grid, a scanner beam, rising bubbles and
 * glowing flasks. Purely decorative (aria-hidden, no pointer events, respects reduced motion).
 * Left/right are intentionally physical here – it is a background picture.
 */
export function SecretLabBackdrop() {
  const reduceMotion = useReducedMotion();
  const bubbles = useMemo(
    () =>
      Array.from({ length: 18 }, (_, i) => ({
        id: i,
        left: `${(i * 53) % 100}%`,
        size: 8 + ((i * 7) % 22),
        delay: (i * 0.7) % 6,
        duration: 7 + ((i * 3) % 6),
        color: ['#22d3ee', '#a3e635', '#e879f9', '#facc15'][i % 4],
      })),
    [],
  );
  const flasks = [
    { e: '🧪', left: '3%', top: '22%' },
    { e: '⚗️', left: '92%', top: '30%' },
    { e: '🔬', left: '5%', top: '68%' },
    { e: '🧬', left: '90%', top: '72%' },
  ];

  return (
    <div className="pointer-events-none fixed inset-0 -z-[5] overflow-hidden" aria-hidden>
      {/* dark lab + neon grid */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 30%, rgb(76 29 149 / 0.55), transparent 60%), linear-gradient(180deg, #0b1026 0%, #131a3d 55%, #0b1026 100%)',
        }}
      />
      <div
        className="absolute inset-0 opacity-[0.12]"
        style={{
          backgroundImage: 'linear-gradient(#22d3ee 1px, transparent 1px), linear-gradient(90deg, #22d3ee 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />
      {/* scanner beam */}
      {!reduceMotion && (
        <motion.div
          className="absolute inset-x-0 h-24"
          style={{ background: 'linear-gradient(180deg, transparent, rgb(34 211 238 / 0.18), transparent)' }}
          initial={{ top: '-10%' }}
          animate={{ top: ['-10%', '105%'] }}
          transition={{ duration: 6, repeat: Infinity, ease: 'linear', repeatDelay: 1.5 }}
        />
      )}
      {/* bubbles */}
      {!reduceMotion &&
        bubbles.map((b) => (
          <motion.span
            key={b.id}
            className="absolute bottom-[-40px] rounded-full"
            style={{ left: b.left, width: b.size, height: b.size, background: b.color, boxShadow: `0 0 14px ${b.color}`, opacity: 0.55 }}
            animate={{ y: [0, -1100], x: [0, 14, -10, 0] }}
            transition={{ duration: b.duration, delay: b.delay, repeat: Infinity, ease: 'easeIn' }}
          />
        ))}
      {/* glowing flasks */}
      {flasks.map((f, i) => (
        <motion.span
          key={f.e}
          className="absolute text-6xl"
          style={{ left: f.left, top: f.top, filter: 'drop-shadow(0 0 18px #22d3ee)' }}
          animate={reduceMotion ? undefined : { opacity: [0.35, 0.8, 0.35], rotate: [0, i % 2 ? 8 : -8, 0] }}
          transition={{ duration: 3 + i, repeat: Infinity, ease: 'easeInOut' }}
        >
          {f.e}
        </motion.span>
      ))}
      {/* blinking status lights */}
      <div className="absolute end-4 bottom-4 flex gap-2">
        {['#ef4444', '#facc15', '#22c55e'].map((c, i) => (
          <motion.span
            key={c}
            className="size-3 rounded-full"
            style={{ background: c, boxShadow: `0 0 10px ${c}` }}
            animate={reduceMotion ? undefined : { opacity: [1, 0.2, 1] }}
            transition={{ duration: 1.2, delay: i * 0.4, repeat: Infinity }}
          />
        ))}
      </div>
    </div>
  );
}

/** Door sign at the top of the creator. */
export function SecretLabSign() {
  const t = useT();
  return (
    <div className="relative mx-auto flex w-fit items-center gap-2 rounded-2xl border-[3px] border-cyan-300/70 bg-[#0b1026]/80 px-4 py-1.5 text-cyan-100 shadow-[0_0_24px_rgb(34_211_238_/_0.35)] sm:gap-3 sm:px-5 sm:py-2">
      <span className="text-2xl sm:text-3xl" aria-hidden>
        🔐
      </span>
      <div className="text-start">
        <p className="font-display text-xl font-black tracking-wide sm:text-2xl">{t('lab.secret')}</p>
        <p className="hidden text-sm font-bold text-cyan-200/80 sm:block">{t('lab.youngOnly')}</p>
      </div>
      {/* Hebrew: on the lock (right corner). English is wider – it sits on the far (right) corner, off the lock. */}
      <span className="absolute -top-3 -start-6 rotate-12 rounded-md border-2 border-red-500 bg-red-500/15 px-2 text-sm font-black text-red-400 ltr:start-auto ltr:-end-6">
        {t('lab.topSecret')}
      </span>
    </div>
  );
}
