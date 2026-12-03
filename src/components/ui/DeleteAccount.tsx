import { AnimatePresence } from 'framer-motion';
import { useState } from 'react';
import { deleteMyAccount } from '../../services/cloud';
import { ConfirmDialog } from './ConfirmDialog';

/**
 * "🗑️ מחיקת החשבון" (Google Play: in-app account deletion). Two clear steps, so a child can't do it by accident;
 * on success the account, every hero / book / coloring page and the credits are gone and the user is signed out.
 */
export function DeleteAccountLink() {
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');

  const run = async () => {
    setStep(0);
    setState('busy');
    if (!(await deleteMyAccount())) setState('failed');
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setStep(1)}
        disabled={state === 'busy'}
        className="inline-flex min-h-12 items-center gap-1 text-sm font-semibold text-lab-ink/60 underline-offset-4 hover:underline"
      >
        <span aria-hidden>🗑️</span> {state === 'busy' ? 'מוחקים את החשבון...' : 'מחיקת החשבון'}
      </button>
      {state === 'failed' && (
        <span role="alert" className="text-sm font-bold text-red-700">
          😕 לא הצלחנו למחוק. נסו שוב.
        </span>
      )}
      <AnimatePresence>
        {step === 1 && (
          <ConfirmDialog
            key="ask"
            emoji="🧑‍🤝‍🧑"
            title="למחוק את החשבון?"
            text="זה החלטה של מבוגר. יימחקו כל הגיבורים, הספרים, דפי הצביעה והקרדיטים – ואי אפשר להחזיר אותם."
            options={[{ label: '➡️ המשך', variant: 'orange', onClick: () => setStep(2) }]}
            onCancel={() => setStep(0)}
          />
        )}
        {step === 2 && (
          <ConfirmDialog
            key="sure"
            emoji="⚠️"
            title="בטוחים לגמרי?"
            text="החשבון וכל מה שיצרתם יימחקו לתמיד."
            options={[{ label: '🗑️ כן, למחוק הכול', variant: 'orange', onClick: () => void run() }]}
            onCancel={() => setStep(0)}
          />
        )}
      </AnimatePresence>
    </>
  );
}
