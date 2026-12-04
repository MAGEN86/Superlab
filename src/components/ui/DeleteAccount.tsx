import { AnimatePresence } from 'framer-motion';
import { useState } from 'react';
import { deleteMyAccount } from '../../services/cloud';
import { ConfirmDialog } from './ConfirmDialog';

type Step = 'ask' | 'sure' | 'busy' | 'failed';

/**
 * "🗑️ מחיקת החשבון" (Google Play: in-app account deletion), opened from the account menu. Two clear steps, so a
 * child can't do it by accident; on success the account, every hero / book / coloring page and the credits are
 * gone and the user is signed out. Mount it to start at the first question; `onClose` = the user stepped back.
 */
export function DeleteAccountDialogs({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState<Step>('ask');

  const run = async () => {
    setStep('busy');
    if (!(await deleteMyAccount())) setStep('failed');
  };

  return (
    <AnimatePresence mode="wait">
      {step === 'ask' && (
        <ConfirmDialog
          key="ask"
          emoji="🧑‍🤝‍🧑"
          title="למחוק את החשבון?"
          text="זה החלטה של מבוגר. יימחקו כל הגיבורים, הספרים, דפי הצביעה והקרדיטים – ואי אפשר להחזיר אותם."
          options={[{ label: '➡️ המשך', variant: 'orange', onClick: () => setStep('sure') }]}
          onCancel={onClose}
        />
      )}
      {step === 'sure' && (
        <ConfirmDialog
          key="sure"
          emoji="⚠️"
          title="בטוחים לגמרי?"
          text="החשבון וכל מה שיצרתם יימחקו לתמיד."
          options={[{ label: '🗑️ כן, למחוק הכול', variant: 'orange', onClick: () => void run() }]}
          onCancel={onClose}
        />
      )}
      {step === 'busy' && (
        <ConfirmDialog key="busy" emoji="⏳" title="מוחקים את החשבון..." text="רק רגע." options={[]} onCancel={onClose} />
      )}
      {step === 'failed' && (
        <ConfirmDialog
          key="failed"
          emoji="😕"
          title="לא הצלחנו למחוק"
          text="משהו השתבש. אפשר לנסות שוב עוד רגע."
          options={[{ label: '🔁 לנסות שוב', variant: 'orange', onClick: () => void run() }]}
          onCancel={onClose}
        />
      )}
    </AnimatePresence>
  );
}
