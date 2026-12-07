import { AnimatePresence } from 'framer-motion';
import { useState } from 'react';
import { deleteMyAccount } from '../../services/cloud';
import { ConfirmDialog } from './ConfirmDialog';
import { useT } from '../../hooks/useLang';

type Step = 'ask' | 'sure' | 'busy' | 'failed';

/**
 * "🗑️ מחיקת החשבון" (Google Play: in-app account deletion), opened from the account menu. Two clear steps, so a
 * child can't do it by accident; on success the account, every hero / book / coloring page and the credits are
 * gone and the user is signed out. Mount it to start at the first question; `onClose` = the user stepped back.
 */
export function DeleteAccountDialogs({ onClose }: { onClose: () => void }) {
  const t = useT();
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
          title={t('delete.title')}
          text={t('delete.text')}
          options={[{ label: t('delete.continue'), variant: 'orange', onClick: () => setStep('sure') }]}
          onCancel={onClose}
        />
      )}
      {step === 'sure' && (
        <ConfirmDialog
          key="sure"
          emoji="⚠️"
          title={t('delete.sureTitle')}
          text={t('delete.sureText')}
          options={[{ label: t('delete.confirm'), variant: 'orange', onClick: () => void run() }]}
          onCancel={onClose}
        />
      )}
      {step === 'busy' && (
        <ConfirmDialog key="busy" emoji="⏳" title={t('delete.busy')} text={t('delete.busyText')} options={[]} onCancel={onClose} />
      )}
      {step === 'failed' && (
        <ConfirmDialog
          key="failed"
          emoji="😕"
          title={t('delete.failedTitle')}
          text={t('delete.failedText')}
          options={[{ label: t('delete.retry'), variant: 'orange', onClick: () => void run() }]}
          onCancel={onClose}
        />
      )}
    </AnimatePresence>
  );
}
