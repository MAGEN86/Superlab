import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { LoaderCircle, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useCredits } from '../../hooks/useAppConfig';
import { useCanBuy } from '../../hooks/useCanBuy';
import { useT } from '../../hooks/useLang';
import { useParentGate } from '../../hooks/useParentGate';
import { buyPack, cachedOffers, loadOffers, type PackOffer } from '../../services/billing';
import { playSound } from '../../services/sound';
import { Button3D } from './Button3D';
import { DIALOG_ATTR, toBody } from './dialogLayer';

/**
 * "🛒 לקנות קרדיטים" – only in the Play app when the server can check purchases (otherwise nothing is shown).
 * A grown-up answers the parent gate first, then picks a pack in Google's purchase sheet.
 */
/** `onBought`: called when the window closes after a purchase (the pop-over that offered it closes too). */
export function BuyCreditsButton({ className = '', onBought }: { className?: string; onBought?: () => void }) {
  const t = useT();
  const available = useCanBuy();
  const [open, setOpen] = useState(false);
  const { ask, gate } = useParentGate();
  const still = useReducedMotion();

  if (!available) return null;
  return (
    <>
      {/* The main way to get credits: a gold "treasure" button – a coin in a round badge, a shine that sweeps across
          now and then, a small "+" badge (the owner asked for a nicer one, Dec 2026). */}
      <button
        type="button"
        onClick={() => ask(() => setOpen(true))}
        className={`btn-3d relative w-full overflow-hidden bg-gradient-to-b from-amber-200 via-amber-300 to-amber-500 py-1.5 ps-2 pe-4 text-lab-ink ${className}`}
      >
        <span aria-hidden className="pointer-events-none absolute inset-x-3 top-1 h-1/3 rounded-full bg-white/45 blur-[2px]" />
        {!still && (
          <motion.span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 w-10 -skew-x-12 bg-gradient-to-r from-transparent via-white/70 to-transparent"
            initial={{ left: '-25%' }}
            animate={{ left: ['-25%', '125%'] }}
            transition={{ duration: 1.1, repeat: Infinity, repeatDelay: 3.2, ease: 'easeInOut' }}
          />
        )}
        <span aria-hidden className="relative flex size-10 shrink-0 items-center justify-center rounded-full border-2 border-lab-ink/80 bg-white/70 shadow-[inset_0_-3px_0_rgb(180_83_9/0.25)]">
          <span className="text-2xl leading-none drop-shadow-[0_2px_1px_rgb(120_53_15/0.45)]">🪙</span>
          <span className="absolute -end-1 -top-1 flex size-5 items-center justify-center rounded-full border-2 border-white bg-lab-green text-xs leading-none font-black text-white">
            +
          </span>
        </span>
        <span className="relative font-display text-xl font-black [text-shadow:0_1px_0_rgb(255_255_255/0.6)]">{t('buy.button')}</span>
      </button>
      {gate}
      <AnimatePresence>{open && (
          <BuyCreditsDialog
            onClose={(bought) => {
              setOpen(false);
              if (bought) onBought?.();
            }}
          />
        )}</AnimatePresence>
    </>
  );
}

type Step =
  | { name: 'loading' }
  | { name: 'pick'; offers: PackOffer[] }
  | { name: 'buying'; offers: PackOffer[]; id: string }
  | { name: 'done'; added: number; id: string }
  | { name: 'pending' }
  | { name: 'failed' }
  | { name: 'noOffers' };

/** The pack's coin picture (public/credits: one coin for 5 … four coins for 50). */
const packPicture = (id: string) => `/credits/${id}.png`;

/** Each pack its own soft color (sky → lavender → green "best" → gold), the number in a matching deep tone. */
const PACK_LOOKS: Record<string, { tile: string; number: string }> = {
  credits_5: { tile: 'border-lab-ink from-sky-50 to-sky-100', number: 'text-sky-700' },
  credits_12: { tile: 'border-lab-ink from-violet-50 to-violet-100', number: 'text-violet-700' },
  credits_25: { tile: 'border-lab-green from-emerald-50 to-emerald-100', number: 'text-emerald-700' },
  credits_50: { tile: 'border-lab-ink from-amber-50 to-amber-100', number: 'text-amber-700' },
};

/**
 * "🛒 עוד קרדיטים": a night-lab header with the balance, the four packs as coin tiles (Google's price on a green
 * "button" at the bottom of each, "הכי משתלם" ribbon), a calm safety line – and a happy "done" screen.
 */
function BuyCreditsDialog({ onClose }: { onClose: (bought: boolean) => void }) {
  const t = useT();
  const credits = useCredits();
  // the last prices Google told us show at once (no empty tiles); fresh ones replace them
  const [step, setStep] = useState<Step>(() => (cachedOffers().length ? { name: 'pick', offers: cachedOffers() } : { name: 'loading' }));
  const [tries, setTries] = useState(0);
  const busy = step.name === 'buying';
  const still = useReducedMotion();
  const close = () => onClose(step.name === 'done');

  useEffect(() => {
    let live = true;
    const keepShown = (s: Step) => s.name === 'pick' || s.name === 'buying' || s.name === 'done' || s.name === 'pending';
    loadOffers()
      .then((offers) => live && setStep((s) => (s.name === 'buying' || s.name === 'done' || s.name === 'pending' ? s : offers.length ? { name: 'pick', offers } : { name: 'noOffers' })))
      // Google did not answer (even after a second try): the prices already shown stay; else "couldn't load" + try again
      .catch(() => live && setStep((s) => (keepShown(s) ? s : { name: 'noOffers' })));
    return () => {
      live = false;
    };
  }, [tries]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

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
      onClick={() => !busy && close()}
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
              onClick={close}
              aria-label={t('common.close')}
              // z-10: the title's drop-shadow filter paints it above an un-stacked button and it swallowed the taps
              className="absolute end-2.5 top-2.5 z-10 flex size-11 items-center justify-center rounded-full border-[3px] border-lab-ink bg-white text-lab-ink shadow-[0_3px_0_0_rgb(30_27_75/0.85)] transition-transform hover:scale-105 hover:bg-lab-yellow active:translate-y-[3px] active:shadow-none"
            >
              <X className="size-6" strokeWidth={3.5} aria-hidden />
            </button>
          )}
          <h2 id="buy-title" className="px-11 font-display text-2xl font-black drop-shadow-[0_0_10px_rgb(34_211_238/0.6)]">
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
                {step.offers.map((o, i) => {
                  const mine = step.name === 'buying' && step.id === o.id;
                  const look = PACK_LOOKS[o.id] ?? PACK_LOOKS.credits_5;
                  return (
                    <motion.li key={o.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.07 }}>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void buy(step.offers, o.id)}
                        aria-label={`${t('buy.credits', { credits: o.credits })} – ${o.price}`}
                        className={`relative flex w-full flex-col items-center rounded-3xl border-[3px] bg-gradient-to-b px-2 pb-2.5 pt-3 shadow-pop-sm transition-transform active:translate-y-[3px] active:shadow-none disabled:active:translate-y-0 ${look.tile} ${
                          o.best ? 'ring-4 ring-lab-green/35' : ''
                        } ${busy && !mine ? 'opacity-50' : ''}`}
                      >
                        {o.best && (
                          <span className="absolute -top-3.5 rounded-full border-2 border-white bg-lab-green px-2.5 py-0.5 text-xs font-black whitespace-nowrap text-white shadow-pop-sm">
                            ⭐ {t('buy.best')}
                          </span>
                        )}
                        {/* the coins float gently, one tile after another */}
                        <motion.img
                          src={packPicture(o.id)}
                          alt=""
                          draggable={false}
                          className="size-20 drop-shadow-[0_5px_6px_rgb(180_83_9/0.35)]"
                          animate={still ? undefined : { y: [0, -5, 0] }}
                          transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut', delay: i * 0.35 }}
                        />
                        <span className="flex items-baseline gap-1">
                          <span className={`font-display text-3xl leading-none font-black ${look.number}`}>{o.credits}</span>
                          <span className="text-sm font-bold text-lab-ink/70">{t('buy.unit')}</span>
                        </span>
                        <span
                          className="mt-2 flex min-h-10 w-full items-center justify-center rounded-2xl border-2 border-lab-ink bg-lab-green text-base font-black text-white shadow-[0_3px_0_0_rgb(30_27_75/0.85)]"
                          dir="ltr"
                        >
                          {mine ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : o.price}
                        </span>
                      </button>
                    </motion.li>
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
          {step.name === 'noOffers' && (
            <>
              <p role="alert" className="pt-2 font-bold text-red-700">
                {t('buy.noOffers')}
              </p>
              <Button3D
                variant="green"
                onClick={() => {
                  setStep({ name: 'loading' });
                  setTries((n) => n + 1);
                }}
                className="w-full"
              >
                {t('buy.tryAgain')}
              </Button3D>
            </>
          )}

          {step.name !== 'pick' && step.name !== 'buying' && step.name !== 'loading' && (
            <Button3D variant={step.name === 'done' ? 'green' : 'white'} onClick={close} className="w-full">
              {step.name === 'done' ? t('buy.great') : t('common.close')}
            </Button3D>
          )}
        </div>
      </motion.div>
    </motion.div>,
  );
}
