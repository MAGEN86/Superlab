import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { LOADING_MESSAGES } from '../../data/options';
import { useLang } from '../../hooks/useLang';
import { loadingMessages } from '../../i18n/options';

interface LabLoaderProps {
  emojis: [string, string];
  /** Rotating fun messages (defaults to the hero-lab ones). */
  messages?: readonly string[];
  /** Extra progress line, e.g. "עמוד 2 מתוך 4". */
  note?: string;
  /** Center emoji. */
  centerEmoji?: string;
}

/** How long each loading sentence stays – long enough for a young child to read it. */
const MESSAGE_MS = 3200;

/** Full-screen fun loading state: two animals swirl into a test tube while messages rotate. */
export function LabLoader({ emojis, messages: given, note, centerEmoji = '🧪' }: LabLoaderProps) {
  const lang = useLang();
  const messages = given ?? loadingMessages(LOADING_MESSAGES, 'hero', lang);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setIndex((i) => (i + 1) % messages.length), MESSAGE_MS);
    return () => clearInterval(timer);
  }, [messages.length]);

  return (
    <motion.div
      role="status"
      aria-live="polite"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-8 bg-lab-ink/80 p-6 backdrop-blur-sm"
    >
      <div className="relative flex h-48 w-48 items-center justify-center">
        {emojis.map((emoji, i) => (
          <motion.span
            key={i}
            className="absolute text-7xl"
            animate={{ rotate: 360 }}
            transition={{ repeat: Infinity, duration: 1.6, ease: 'linear', delay: i * 0.8 }}
            style={{ originX: 0.5, originY: 0.5 }}
          >
            <motion.span className="inline-block" style={{ translateY: -60 }}>
              {emoji}
            </motion.span>
          </motion.span>
        ))}
        <motion.span
          className="text-8xl"
          animate={{ scale: [1, 1.15, 1], rotate: [0, -8, 8, 0] }}
          transition={{ repeat: Infinity, duration: 1.2 }}
          aria-hidden
        >
          {centerEmoji}
        </motion.span>
      </div>
      <div className="h-16 text-center">
        <AnimatePresence mode="wait">
          <motion.p
            key={index}
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -20, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 20 }}
            className="font-display text-2xl font-black text-white sm:text-3xl"
          >
            {messages[index % messages.length]}
          </motion.p>
        </AnimatePresence>
      </div>
      {note && <p className="rounded-full bg-white/90 px-4 py-1 text-lg font-bold text-lab-ink">{note}</p>}
    </motion.div>
  );
}
