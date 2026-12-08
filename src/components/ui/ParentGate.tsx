import { motion } from 'framer-motion';
import { Delete } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useT } from '../../hooks/useLang';
import { checkAnswer, makeChallenge, openGate, type GateChallenge } from '../../services/parentGate';
import { Button3D } from './Button3D';
import { DIALOG_ATTR, toBody } from './dialogLayer';

interface ParentGateDialogProps {
  onPass: () => void;
  onCancel: () => void;
}

/**
 * "👨‍👩‍👧 רק להורים": a multiplication question with a big on-screen number pad (no phone keyboard).
 * A wrong answer gives a new question. Escape / tapping outside = cancel.
 */
export function ParentGateDialog({ onPass, onCancel }: ParentGateDialogProps) {
  const t = useT();
  const [challenge, setChallenge] = useState<GateChallenge>(() => makeChallenge());
  const [typed, setTyped] = useState('');
  const [wrong, setWrong] = useState(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
      else if (/^\d$/.test(e.key)) setTyped((v) => (v.length < 3 ? v + e.key : v));
      else if (e.key === 'Backspace') setTyped((v) => v.slice(0, -1));
      else if (e.key === 'Enter') document.getElementById('parent-gate-ok')?.click();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  const submit = () => {
    if (checkAnswer(challenge, typed)) {
      openGate();
      onPass();
    } else {
      setWrong((n) => n + 1);
      setChallenge(makeChallenge());
      setTyped('');
    }
  };

  const key = 'btn-3d min-h-14 bg-white text-2xl font-black text-lab-ink';
  return toBody(
    <motion.div
      {...DIALOG_ATTR}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-lab-ink/60 p-4 backdrop-blur-sm"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onCancel}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="parent-gate-title"
        initial={{ scale: 0.85, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 22 }}
        onClick={(e) => e.stopPropagation()}
        className="card-comic flex max-h-full w-full max-w-sm flex-col items-center gap-3 overflow-y-auto p-5 text-center [@media(max-height:700px)]:gap-2 [@media(max-height:700px)]:p-4"
      >
        <span className="text-5xl [@media(max-height:700px)]:hidden" aria-hidden>
          👨‍👩‍👧
        </span>
        <h2 id="parent-gate-title" className="font-display text-2xl font-black">
          {t('gate.title')}
        </h2>
        <p className="text-base text-lab-ink/70">{t('gate.text')}</p>
        <p className="font-display text-3xl font-black" dir="ltr" aria-live="polite">
          <span className="sr-only">{t('gate.question', { a: challenge.a, b: challenge.b })}</span>
          <span aria-hidden>
            {challenge.a} × {challenge.b} = ?
          </span>
        </p>
        <motion.output
          key={wrong}
          animate={wrong ? { x: [0, -10, 10, -6, 6, 0] } : undefined}
          className="flex h-14 w-32 items-center justify-center rounded-2xl border-[3px] border-lab-ink bg-lab-mist text-3xl font-black"
          dir="ltr"
          aria-label={t('gate.answer')}
        >
          {typed || <span className="text-lab-ink/30">?</span>}
        </motion.output>
        {wrong > 0 && !typed && (
          <p role="alert" className="text-sm font-bold text-red-700">
            {t('gate.wrong')}
          </p>
        )}
        <div className="grid w-full grid-cols-3 gap-2" dir="ltr">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
            <button key={n} type="button" className={key} onClick={() => setTyped((v) => (v.length < 3 ? v + n : v))}>
              {n}
            </button>
          ))}
          <button type="button" className={key} onClick={() => setTyped((v) => v.slice(0, -1))} aria-label={t('gate.erase')}>
            <Delete className="mx-auto size-7" aria-hidden />
          </button>
          <button type="button" className={key} onClick={() => setTyped((v) => (v.length < 3 ? v + '0' : v))}>
            0
          </button>
          <button id="parent-gate-ok" type="button" className="btn-3d min-h-14 bg-lab-green text-2xl font-black text-white" onClick={submit} disabled={!typed} aria-label={t('gate.ok')}>
            ✓
          </button>
        </div>
        <Button3D variant="white" onClick={onCancel} className="w-full">
          {t('common.cancel')}
        </Button3D>
      </motion.div>
    </motion.div>,
  );
}
