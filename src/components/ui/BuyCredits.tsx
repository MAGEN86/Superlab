import { AnimatePresence, motion } from 'framer-motion';
import { LoaderCircle, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useCredits } from '../../hooks/useAppConfig';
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
      {/* The main way to get credits: a big shiny green "store" button – a coin + the words. */}
      <button
        type="button"
        onClick={() => ask(() => setOpen(true))}
        className={`btn-3d relative w-full overflow-hidden bg-gradient-to-b from-emerald-300 via-lab-green to-emerald-600 py-2 text-white ${className}`}
      >
        <span aria-hidden className="pointer-events-none absolute inset-x-2 top-1 h-1/3 rounded-full bg-white/30 blur-[2px]" />
        <span aria-hidden className="relative text-3xl drop-shadow-[0_2px_0_rgb(30_27_75/0.5)]">
          🪙
        </span>
        <span className="relative font-display text-xl font-black [text-shadow:0_2px_0_rgb(6_78_59/0.55)]">{t('buy.button')}</span>
      </button>
      {gate}
      <AnimatePresence>{open && <BuyCreditsDialog onClose={() => setOpen(false)} />}</AnimatePresence>
    </>
  );
}

type Step =
  | { name: 'loading' }
  | { name: 'pick'; offers: PackOffer[] }
  | { name: 'buying'; offers: PackOffer[]; id: string }
  | { name: 'done'; added: number; id: string }
  | { name: 'pending' }
  | { name: 'failed' };

/** The pack's coin picture (public/credits: one coin for 5 … four coins for 50). */
const packPicture = (id: string) => `/credits/${id}.png`;

/**
 * "🛒 עוד קרדיטים": a night-lab header with the balance, the four packs as coin tiles (Google's price on a green
 * "button" at the bottom of each, "הכי משתלם" ribbon), a calm safety line – and a happy "done" screen.
 */
function BuyCreditsDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const credits = useCredits();
  const [step, setStep] = useState<Step>({ name: 'loading' });
  const busy = step.name === 'buying';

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
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, busy]);

  const buy = async (offers: PackOffer[], id: string) => {
    setStep({ name: 'buying', offers, id });
    const result = await buyPack(id);
    if (result.ok) {
      playSound('fanfare');
      setStep({ name: 'done', added: result.added, id });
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
      onClick={() => !busy && onClose()}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="buy-title"
        initial={{ scale: 0.85, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 22 }}
        onClick={(e) => e.stopPropagation()}
        className="card-comic flex max-h-full w-full max-w-md flex-col overflow-hidden text-center"
      >
        {/* Header: the night lab, title + what a credit buys + the balance now */}
        <div className="relative shrink-0 border-b-[3px] border-lab-neon/70 bg-gradient-to-b from-[#1e3a8a] to-lab-night px-5 pb-4 pt-5 text-white">
          {!busy && (
            <button
              type="button"
              onClick={onClose}
              aria-label={t('common.close')}
              className="absolute end-2 top-2 flex size-11 items-center justify-center rounded-full text-white/80 hover:bg-white/10"
            >
              <X className="size-6" aria-hidden />
            </button>
          )}
          <h2 id="buy-title" className="font-display text-2xl font-black drop-shadow-[0_0_10px_rgb(34_211_238/0.6)]">
            {t('buy.title')}
          </h2>
          <p className="mt-1 text-sm text-white/80">{t('buy.text')}</p>
          {credits !== null && (
            <p className="mx-auto mt-3 w-fit rounded-full border-2 border-lab-yellow/70 bg-lab-yellow/15 px-3 py-1 text-sm font-black text-lab-yellow">
              {t('buy.have', { credits })}
            </p>
          )}
        </div>

        <div className="flex flex-col items-center gap-3 overflow-y-auto p-4">
          {step.name === 'loading' && (
            <ul className="grid w-full grid-cols-2 gap-3" aria-label={t('common.loading')}>
              {[0, 1, 2, 3].map((n) => (
                <li key={n} className="h-44 animate-pulse rounded-3xl bg-lab-mist" />
              ))}
            </ul>
          )}

          {(step.name === 'pick' || step.name === 'buying') && (
            <>
              <ul className="grid w-full grid-cols-2 gap-3 pt-2">
                {step.offers.map((o) => {
                  const mine = step.name === 'buying' && step.id === o.id;
                  return (
                    <li key={o.id}>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void buy(step.offers, o.id)}
                        aria-label={`${t('buy.credits', { credits: o.credits })} – ${o.price}`}
                        className={`relative flex w-full flex-col items-center rounded-3xl border-[3px] px-2 pb-2 pt-3 shadow-pop-sm transition-transform active:translate-y-[3px] active:shadow-none disabled:active:translate-y-0 ${
                          o.best ? 'border-lab-green bg-gradient-to-b from-green-50 to-emerald-100' : 'border-lab-ink bg-gradient-to-b from-white to-lab-mist'
                        } ${busy && !mine ? 'opacity-50' : ''}`}
                      >
                        {o.best && (
                          <span className="absolute -top-3 rounded-full border-2 border-white bg-lab-green px-2 py-0.5 text-xs font-black text-white shadow-pop-sm">
                            ⭐ {t('buy.best')}
                          </span>
                        )}
                        <img src={packPicture(o.id)} alt="" className="size-20 drop-shadow-[0_4px_6px_rgb(180_83_9/0.35)]" draggable={false} />
                        <span className="font-display text-lg font-black">{t('buy.credits', { credits: o.credits })}</span>
                        <span
                          className="mt-1 flex min-h-9 w-full items-center justify-center rounded-2xl bg-lab-green text-base font-black text-white"
                          dir="ltr"
                        >
                          {mine ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : o.price}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {busy && (
                <p role="status" className="flex items-center gap-2 font-bold">
                  <LoaderCircle className="size-5 animate-spin" aria-hidden />
                  {t('buy.busy')}
                </p>
              )}
              <p className="text-xs text-lab-ink/60">{t('buy.fine')}</p>
            </>
          )}

          {step.name === 'done' && (
            <div role="status" className="flex flex-col items-center gap-2 py-2">
              <motion.img
                src={packPicture(step.id)}
                alt=""
                className="size-28"
                initial={{ scale: 0.3, rotate: -30 }}
                animate={{ scale: [0.3, 1.15, 1], rotate: 0 }}
                transition={{ duration: 0.6 }}
              />
              <p className="font-display text-2xl font-black">{t('buy.done', { credits: step.added })}</p>
              {credits !== null && <p className="font-bold text-lab-ink/70">{t('buy.have', { credits })}</p>}
            </div>
          )}
          {step.name === 'pending' && (
            <p role="status" className="py-4 font-bold">
              {t('buy.pending')}
            </p>
          )}
          {step.name === 'failed' && (
            <p role="alert" className="py-4 font-bold text-red-700">
              {t('buy.failed')}
            </p>
          )}

          {step.name !== 'pick' && step.name !== 'buying' && step.name !== 'loading' && (
            <Button3D variant={step.name === 'done' ? 'green' : 'white'} onClick={onClose} className="w-full">
              {step.name === 'done' ? t('buy.great') : t('common.close')}
            </Button3D>
          )}
        </div>
      </motion.div>
    </motion.div>,
  );
}
