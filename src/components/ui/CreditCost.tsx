import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { useAppConfig, useCredits } from '../../hooks/useAppConfig';
import { requestMoreCredits, type CreditRequestResult } from '../../services/appConfig';
import { useT } from '../../hooks/useLang';
import { useParentGate } from '../../hooks/useParentGate';
import { BuyCreditsButton } from './BuyCredits';
import { useCanBuy } from '../../hooks/useCanBuy';
import { inDialog } from './dialogLayer';

/**
 * "🪙 5" next to a button that draws AI pictures. Red with "חסרים 2" when the balance is not enough
 * (`compact`: just a small "🪙5" coin, red when short).
 * Nothing when credits are not used here or pictures are free.
 */
export function CreditCost({ pictures, compact = false }: { pictures: number; compact?: boolean }) {
  const t = useT();
  const credits = useCredits();
  const perImage = useAppConfig().credits.perImage;
  const price = pictures * perImage;
  if (credits === null || price <= 0) return null;
  const missing = Math.max(0, price - credits);
  if (compact) {
    // Small coin badge for tight places (phones): red when there are not enough credits.
    return (
      <span
        className={`flex items-center gap-0.5 whitespace-nowrap rounded-full px-1.5 py-0.5 text-sm font-black ${missing > 0 ? 'bg-red-100 text-red-700' : 'bg-white/85 text-lab-ink'}`}
        aria-label={missing > 0 ? t('credits.costsMissing', { price, missing }) : t('credits.costs', { price })}
      >
        <span aria-hidden>🪙</span>
        {price}
      </span>
    );
  }
  return missing > 0 ? (
    <span className="whitespace-nowrap rounded-full bg-red-100 px-2 py-0.5 text-sm font-black text-red-700" aria-label={t('credits.costsMissing', { price, missing })}>
      🪙 {price} · {t('credits.missingShort', { missing })}
    </span>
  ) : (
    <span className="whitespace-nowrap rounded-full bg-white/85 px-2 py-0.5 text-base font-black text-lab-ink" aria-label={t('credits.costs', { price })}>
      🪙 {price}
    </span>
  );
}

/** "🙋 לבקש עוד קרדיטים" – one tap sends the owner a Telegram message (at most once an hour). */
/** 🙋 Ask the lab manager for credits. `quiet` = a small second choice under the buy button (the Play app). */
export function RequestCreditsButton({ className = '', quiet = false }: { className?: string; quiet?: boolean }) {
  const t = useT();
  const [state, setState] = useState<'idle' | 'busy' | CreditRequestResult>('idle');
  const done = state === 'sent' || state === 'already';
  const { ask, gate } = useParentGate();
  return (
    <div className={`flex flex-col items-center gap-1 ${className}`}>
      <button
        type="button"
        disabled={state === 'busy' || done}
        onClick={() =>
          ask(async () => {
            setState('busy');
            setState(await requestMoreCredits());
          })
        }
        className={
          quiet
            ? 'min-h-11 rounded-2xl px-3 text-sm font-bold text-lab-ink/70 underline decoration-lab-ink/30 underline-offset-4 disabled:opacity-60'
            : 'btn-3d bg-lab-yellow text-lab-ink'
        }
      >
        {state === 'busy' ? t('credits.askBusy') : done ? t('credits.askSent') : quiet ? t('credits.askQuiet') : t('credits.ask')}
      </button>
      {gate}
      {state === 'sent' && <span className="text-sm font-bold">{t('credits.askSentText')}</span>}
      {state === 'already' && <span className="text-sm font-bold">{t('credits.askAlready')}</span>}
      {state === 'failed' && (
        <span role="alert" className="text-sm font-bold text-red-700">
          {t('credits.askFailed')}
        </span>
      )}
    </div>
  );
}

/** Shown instead of starting an action that needs more credits than the child has. */
export function NoCreditsNotice({ missing, onClose }: { missing: number; onClose?: () => void }) {
  const t = useT();
  const canBuy = useCanBuy();
  return (
    <motion.div
      role="alert"
      initial={{ y: -8, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      className="card-comic flex flex-col items-center gap-3 border-lab-orange bg-lab-cream p-4 text-center"
    >
      <p className="text-lg font-black">{missing === 1 ? t('credits.missingOne') : t('credits.missingMany', { missing })}</p>
      <p className="text-sm text-lab-ink/70">{t('credits.whyAsk')}</p>
      {/* The Play app: buy (a grown-up, behind the parent gate); everywhere: ask the lab manager. */}
      <BuyCreditsButton onBought={onClose} />
      <RequestCreditsButton quiet={canBuy} />
      {onClose && (
        <button type="button" onClick={onClose} className="min-h-11 text-sm font-bold text-lab-ink/60 underline">
          {t('common.close')}
        </button>
      )}
    </motion.div>
  );
}

/** The balance chip in the header – tap it to see what credits are for and to ask for more. */
export function CreditBalance() {
  const t = useT();
  const canBuy = useCanBuy();
  const credits = useCredits();
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    const onDown = (e: PointerEvent) => !boxRef.current?.contains(e.target as Node) && !inDialog(e.target) && setOpen(false);
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [open]);

  if (credits === null) return null;
  return (
    <div ref={boxRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={t('credits.youHave', { credits })}
        className={`flex min-h-11 items-center gap-1 rounded-2xl border-[3px] px-2 text-base font-black sm:min-h-[52px] sm:px-3 sm:text-lg ${
          credits > 0 ? 'border-lab-yellow/80 bg-lab-yellow/15 text-lab-yellow' : 'border-lab-orange bg-lab-orange/20 text-orange-200'
        }`}
      >
        <span aria-hidden>🪙</span>
        {credits}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.95 }}
            transition={{ duration: 0.15 }}
            className="absolute top-full end-0 z-50 mt-2 flex w-64 flex-col items-center gap-2 rounded-3xl border-[3px] border-lab-ink bg-white p-4 text-center text-lab-ink shadow-soft"
          >
            <p className="font-display text-2xl font-black">{t('credits.balance', { credits })}</p>
            <p className="text-sm text-lab-ink/70">{t('credits.prices')}</p>
            <BuyCreditsButton onBought={() => setOpen(false)} />
            <RequestCreditsButton quiet={canBuy} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
