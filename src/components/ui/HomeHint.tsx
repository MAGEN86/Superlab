import { motion, useReducedMotion } from 'framer-motion';
import { useEffect } from 'react';
import { useT } from '../../hooks/useLang';
import { playSound } from '../../services/sound';

interface HomeHintProps {
  onClose: () => void;
}

/**
 * פרופסור ינשופי's ONE-TIME tip (the owner's decision, Dec 2026 – no back / home buttons added to the screens): the first
 * time the child is on the gallery, the stories shelf, an activity or the hall (App HOME_HINT_VIEWS – never over the wizard
 * or a new hero's card), a speech bubble hangs under the header's 🧪 flask and says that the flask leads
 * to the main page. A tap anywhere on it closes it for good (settings `homeHintSeen`); so does tapping the flask itself.
 */
export function HomeHint({ onClose }: HomeHintProps) {
  const t = useT();
  const reduceMotion = useReducedMotion();
  useEffect(() => playSound('hoot'), []);

  return (
    <div className="pointer-events-none absolute inset-x-0 top-full flex justify-center px-3 pt-4">
      <motion.button
        type="button"
        onClick={onClose}
        initial={reduceMotion ? false : { scale: 0.5, opacity: 0, y: -14 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 360, damping: 20, delay: 0.4 }}
        style={{ transformOrigin: '50% 0%' }}
        className="pointer-events-auto relative flex w-full max-w-sm items-center gap-3 rounded-[1.75rem] border-[3px] border-lab-neon bg-gradient-to-b from-white to-lab-cream py-3 ps-3 pe-4 text-start text-lab-ink shadow-[0_0_0_5px_rgb(34_211_238_/_0.18),0_0_22px_rgb(34_211_238_/_0.55),0_12px_28px_rgb(11_16_38_/_0.45)]"
      >
        {/* the bubble's tail, pointing up at the flask (physical left: the bubble is centred under it in both directions) */}
        <span aria-hidden className="absolute -top-[13px] left-1/2 size-6 -translate-x-1/2 rotate-45 rounded-tl-md border-l-[3px] border-t-[3px] border-lab-neon bg-white" />
        {/* a little lab sparkle in the corners */}
        <span aria-hidden className="absolute -top-2 end-4 text-sm">✨</span>
        <span aria-hidden className="absolute -bottom-2 start-16 text-xs">✨</span>

        {/* the professor, in a round purple badge */}
        <motion.span
          aria-hidden
          className="flex size-14 shrink-0 items-center justify-center rounded-full border-[3px] border-white bg-gradient-to-br from-lab-purple to-indigo-900 text-3xl leading-none shadow-[0_0_0_3px_rgb(124_58_237_/_0.35),0_4px_10px_rgb(30_27_75_/_0.4)]"
          animate={reduceMotion ? undefined : { y: [0, -3, 0], rotate: [0, -6, 6, 0] }}
          transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
        >
          🦉
        </motion.span>

        <span className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="self-start rounded-full bg-lab-purple/10 px-2.5 py-0.5 text-xs font-black text-lab-purple sm:text-sm">{t('guide.name')}</span>
          <span className="text-base font-bold leading-snug sm:text-lg">{t('hint.home')}</span>
          <span className="mt-0.5 self-end rounded-full border-2 border-lab-ink bg-lab-green px-4 py-1 text-sm font-black text-white shadow-pop-sm">
            {t('hint.ok')}
          </span>
        </span>
      </motion.button>
    </div>
  );
}
