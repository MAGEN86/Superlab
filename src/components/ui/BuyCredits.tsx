import { AnimatePresence, motion } from 'framer-motion';
import { LoaderCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useCanBuy } from '../../hooks/useCanBuy';
import { useT } from '../../hooks/useLang';
import { useParentGate } from '../../hooks/useParentGate';
import { buyPack, loadOffers, type PackOffer } from '../../services/billing';
import { playSound } from '../../services/sound';
import { Button3D } from './Button3D';
import { DIALOG_ATTR, toBody } from './dialogLayer';

/**
 * "🛒 לקנות קרדיטים" – only in the Play app when the server can check purchases (otherwise nothing is shown).
 * A grown-up answers the parent gate first, then picks a pack in Google's purchase sheet.
 */
export function BuyCreditsButton({ className = '' }: { className?: string }) {
  const t = useT();
  const available = useCanBuy();
  const [open, setOpen] = useState(false);
  const { ask, gate } = useParentGate();

  if (!available) return null;
  return (
    <>
      {/* The main way to get credits: a big shiny green "store" button – coins + two lines (what / how). */}
      <button
        type="button"
        onClick={() => ask(() => setOpen(true))}
        className={`btn-3d relative w-full overflow-hidden bg-gradient-to-b from-emerald-300 via-lab-green to-emerald-600 py-2 text-white ${className}`}
      >
        <span aria-hidden className="pointer-events-none absolute inset-x-2 top-1 h-1/3 rounded-full bg-white/30 blur-[2px]" />
        <span aria-hidden className="relative text-3xl drop-shadow-[0_2px_0_rgb(30_27_75/0.5)]">
          🪙
        </span>
        <span className="relative flex flex-col items-start leading-tight">
          <span className="font-display text-xl font-black [text-shadow:0_2px_0_rgb(6_78_59/0.55)]">{t('buy.button')}</span>
          <span className="text-xs font-bold text-white/90">{t('buy.sub')}</span>
        </span>
      </button>
      {gate}
      <AnimatePresence>{open && <BuyCreditsDialog onClose={() => setOpen(false)} />}</AnimatePresence>
    </>
  );
}

type Step = { name: 'loading' } | { name: 'pick'; offers: PackOffer[] } | { name: 'buying'; offers: PackOffer[] } | { name: 'done'; added: number } | { name: 'pending' } | { name: 'failed' };

function BuyCreditsDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const [step, setStep] = useState<Step>({ name: 'loading' });

  useEffect(() => {
    let live = true;
    loadOffers()
      .then((offers) => live && setStep(offers.length ? { name: 'pick', offers } : { name: 'failed' }))
      .catch(() => live && setStep({ name: 'failed' }));
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && step.name !== 'buying' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, step.name]);

  const buy = async (offers: PackOffer[], id: string) => {
    setStep({ name: 'buying', offers });
    const result = await buyPack(id);
    if (result.ok) {
      playSound('fanfare');
      setStep({ name: 'done', added: result.added });
    } else if (result.reason === 'cancelled') setStep({ name: 'pick', offers });
    else setStep(result.reason === 'pending' ? { name: 'pending' } : { name: 'failed' });
  };

  return toBody(
    <motion.div
      {...DIALOG_ATTR}
      className="fixed inset-0 z-50 flex items-center justify-center bg-lab-ink/60 p-4 backdrop-blur-sm"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={() => step.name !== 'buying' && onClose()}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="buy-title"
        initial={{ scale: 0.85, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 22 }}
        onClick={(e) => e.stopPropagation()}
        className="card-comic flex max-h-full w-full max-w-md flex-col items-center gap-3 overflow-y-auto p-5 text-center"
      >
        <h2 id="buy-title" className="font-display text-2xl font-black">
          {t('buy.title')}
        </h2>

        {step.name === 'loading' && <LoaderCircle className="size-10 animate-spin text-lab-purple" aria-label={t('common.loading')} />}

        {(step.name === 'pick' || step.name === 'buying') && (
          <>
            <p className="text-sm text-lab-ink/70">{t('buy.text')}</p>
            <ul className="grid w-full grid-cols-2 gap-3">
              {step.offers.map((o) => (
                <li key={o.id}>
                  <button
                    type="button"
                    disabled={step.name === 'buying'}
                    onClick={() => void buy(step.offers, o.id)}
                    className={`relative flex min-h-28 w-full flex-col items-center justify-center gap-1 rounded-3xl border-[3px] p-2 shadow-pop-sm disabled:opacity-60 ${
                      o.best ? 'border-lab-green bg-green-50' : 'border-lab-ink bg-white'
                    }`}
                  >
                    {o.best && <span className="absolute -top-3 rounded-full bg-lab-green px-2 text-xs font-black text-white">{t('buy.best')}</span>}
                    <span className="text-3xl" aria-hidden>
                      {o.emoji}
                    </span>
                    <span className="font-display text-xl font-black">{t('buy.credits', { credits: o.credits })}</span>
                    <span className="text-lg font-bold text-lab-ink/80" dir="ltr">
                      {o.price}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {step.name === 'buying' && (
              <p role="status" className="flex items-center gap-2 font-bold">
                <LoaderCircle className="size-5 animate-spin" aria-hidden />
                {t('buy.busy')}
              </p>
            )}
            <p className="text-xs text-lab-ink/60">{t('buy.fine')}</p>
          </>
        )}

        {step.name === 'done' && (
          <p role="status" className="text-xl font-black">
            {t('buy.done', { credits: step.added })}
          </p>
        )}
        {step.name === 'pending' && <p role="status" className="font-bold">{t('buy.pending')}</p>}
        {step.name === 'failed' && (
          <p role="alert" className="font-bold text-red-700">
            {t('buy.failed')}
          </p>
        )}

        {step.name !== 'buying' && (
          <Button3D variant={step.name === 'done' ? 'green' : 'white'} onClick={onClose} className="w-full">
            {step.name === 'done' ? t('buy.great') : t('common.close')}
          </Button3D>
        )}
      </motion.div>
    </motion.div>,
  );
}
