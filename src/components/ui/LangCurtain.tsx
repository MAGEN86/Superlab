import { useState, useSyncExternalStore } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Languages } from 'lucide-react';
import { LANG_DIR, setLang, type Lang } from '../../i18n';
import { finishLangSwitch, getPendingLang, subscribeLangSwitch } from '../../i18n/switchLang';

const LANG_NAME: Record<Lang, string> = { he: 'עברית', en: 'English' };

/** How long the curtain stays closed after the switch, so the new layout settles before it shows. */
const HOLD_MS = 280;

/**
 * 🌐 A short night-lab curtain over the whole app while the language changes (i18n/switchLang): fade in → the
 * language and page direction change underneath → fade out. Mounted once in main.tsx.
 */
export function LangCurtain() {
  const target = useSyncExternalStore(subscribeLangSwitch, getPendingLang, () => null);
  const [leaving, setLeaving] = useState(false);

  return (
    <AnimatePresence
      onExitComplete={() => {
        setLeaving(false);
        finishLangSwitch();
      }}
    >
      {target && !leaving && (
        <motion.div
          key="lang-curtain"
          role="status"
          aria-live="polite"
          variants={{ hidden: { opacity: 0 }, shown: { opacity: 1 } }}
          initial="hidden"
          animate="shown"
          exit="hidden"
          transition={{ duration: 0.22, ease: 'easeOut' }}
          onAnimationComplete={(definition) => {
            if (definition !== 'shown') return;
            setLang(target);
            window.setTimeout(() => setLeaving(true), HOLD_MS);
          }}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-lab-night"
        >
          <motion.div
            lang={target}
            dir={LANG_DIR[target]}
            initial={{ scale: 0.85, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.3, ease: 'easeOut' }}
            className="flex flex-col items-center gap-3 text-lab-neon"
          >
            <motion.span
              animate={{ rotate: 360 }}
              transition={{ duration: 0.9, ease: 'easeInOut' }}
              className="flex size-20 items-center justify-center rounded-full border-[3px] border-lab-neon/60 shadow-[0_0_32px_rgba(34,211,238,0.45)]"
              aria-hidden
            >
              <Languages className="size-10" />
            </motion.span>
            <span className="font-display text-3xl font-bold text-white drop-shadow-[0_0_12px_rgba(34,211,238,0.6)]">
              {LANG_NAME[target]}
            </span>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
