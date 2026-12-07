import { AnimatePresence, motion } from 'framer-motion';
import { useEffect } from 'react';
import { useCredits, useGiftNotice } from '../../hooks/useAppConfig';
import { closeGiftNotice, giftTitle } from '../../services/appConfig';
import { playSound } from '../../services/sound';
import { Button3D } from './Button3D';
import { Confetti } from './Confetti';
import { useT } from '../../hooks/useLang';

/**
 * "🎉 קיבלתם 14 קרדיטים!" – a big celebration pop-up, once per gift from the owner (admin page / Telegram buttons).
 * Never for the welcome gift or a refunded picture: the server only reports the owner's gifts.
 */
export function CreditGiftNotice() {
  const t = useT();
  const amount = useGiftNotice();
  const credits = useCredits();

  useEffect(() => {
    if (amount <= 0) return;
    playSound('fanfare');
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeGiftNotice();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [amount]);

  return (
    <AnimatePresence>
      {amount > 0 && (
        <motion.div
          key="credit-gift"
          className="fixed inset-0 z-50 flex items-center justify-center bg-lab-ink/60 p-4 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={closeGiftNotice}
        >
          <motion.div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="credit-gift-title"
            aria-describedby="credit-gift-text"
            initial={{ scale: 0.7, y: 30 }}
            animate={{ scale: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 18 }}
            onClick={(e) => e.stopPropagation()}
            className="card-comic relative flex w-full max-w-md flex-col items-center gap-3 border-lab-yellow bg-lab-cream p-6 text-center sm:gap-4 sm:p-8"
          >
            <Confetti count={26} />
            <motion.span
              className="text-7xl sm:text-8xl"
              aria-hidden
              animate={{ rotate: [0, -10, 10, -6, 0], scale: [1, 1.15, 1] }}
              transition={{ duration: 1.2, repeat: Infinity, repeatDelay: 1.5 }}
            >
              🎉
            </motion.span>
            <h2 id="credit-gift-title" className="font-display text-3xl font-black text-lab-ink sm:text-4xl">
              {giftTitle(amount)}
            </h2>
            <p id="credit-gift-text" className="text-lg font-bold text-lab-ink/80 sm:text-xl">
              {t('gift.from')}
              {credits !== null && (
                <>
                  <br />
                  {t('gift.nowBefore')} <span className="whitespace-nowrap font-black text-lab-ink">🪙 {credits}</span> {t('gift.nowAfter')}
                </>
              )}
            </p>
            <Button3D variant="green" size="lg" onClick={closeGiftNotice} className="w-full" autoFocus>
              {t('gift.go')}
            </Button3D>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
