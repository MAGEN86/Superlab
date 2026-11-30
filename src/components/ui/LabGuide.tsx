import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useState } from 'react';
import { playSound } from '../../services/sound';

interface LabGuideProps {
  /** Tips for the current screen; tapping the professor shows the next one. */
  tips: readonly string[];
}

/** "פרופסור ינשופי" – the lab's friendly guide with a speech bubble (tap him for another tip). */
export function LabGuide({ tips }: LabGuideProps) {
  const reduceMotion = useReducedMotion();
  const [state, setState] = useState({ tips, index: 0 });
  // New screen → start again from its first tip (state reset during render, no effect needed).
  if (state.tips !== tips) setState({ tips, index: 0 });
  const tip = tips[state.index % tips.length];

  return (
    <div className="flex items-end gap-3">
      <motion.button
        type="button"
        onClick={() => {
          playSound('hoot');
          setState((s) => ({ ...s, index: s.index + 1 }));
        }}
        aria-label="פרופסור ינשופי – עוד טיפ"
        className="relative shrink-0 text-5xl leading-none sm:text-7xl"
        animate={reduceMotion ? undefined : { y: [0, -6, 0], rotate: [0, -4, 4, 0] }}
        transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
        whileTap={{ scale: 0.85, rotate: 12 }}
      >
        <span aria-hidden>🦉</span>
        <span className="absolute -top-2 -end-1 text-2xl" aria-hidden>
          🥼
        </span>
      </motion.button>
      <AnimatePresence mode="wait">
        <motion.p
          key={tip}
          initial={{ scale: 0.8, opacity: 0, y: 8 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.9, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 400, damping: 24 }}
          aria-live="polite"
          className="relative mb-2 rounded-3xl rounded-es-none border-[3px] border-lab-ink bg-white px-3 py-1.5 text-sm font-bold shadow-pop-sm sm:mb-3 sm:px-4 sm:py-2 sm:text-lg"
        >
          <span className="text-lab-purple">פרופסור ינשופי: </span>
          {tip}
        </motion.p>
      </AnimatePresence>
    </div>
  );
}
