import { AnimatePresence } from 'framer-motion';
import { Flag } from 'lucide-react';
import { useState } from 'react';
import { reportContent, type ContentReport, type ReportReason } from '../../services/notices';
import { ConfirmDialog } from './ConfirmDialog';
import { useT } from '../../hooks/useLang';

const REASONS: ReportReason[] = ['scary', 'inappropriate', 'wrong', 'other'];

interface ReportButtonProps {
  /** What is reported – built when a reason is chosen (e.g. the page that is open right now). */
  getReport: () => ContentReport;
  className?: string;
}

/** 🚩 "דיווח" – lets a child or parent flag an AI picture / text; the owner gets it on Telegram with the picture. */
export function ReportButton({ getReport, className = '' }: ReportButtonProps) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<'idle' | 'busy' | 'sent' | 'failed'>('idle');

  const send = async (reason: ReportReason) => {
    setOpen(false);
    setState('busy');
    setState((await reportContent(getReport(), reason)) ? 'sent' : 'failed');
  };

  return (
    <span className="flex flex-col items-center gap-1">
      {/* Small and quiet (the owner's decision): there for whoever needs it, never pulling the eye from the hero.
          The tap area stays ~44px tall. */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={state === 'busy' || state === 'sent'}
        className={`inline-flex min-h-11 items-center justify-center gap-1 rounded-full px-3 text-sm font-semibold text-lab-ink/45 transition-colors hover:bg-lab-ink/5 hover:text-lab-ink/70 focus-visible:outline-2 focus-visible:outline-lab-purple disabled:hover:bg-transparent ${className}`}
      >
        <Flag className="size-3.5" aria-hidden />
        {state === 'busy' ? t('common.sending') : state === 'sent' ? t('report.sent') : t('report.button')}
      </button>
      {state === 'sent' && <span className="text-xs font-bold text-lab-ink/60">{t('report.thanks')}</span>}
      {state === 'failed' && (
        <span role="alert" className="text-xs font-bold text-red-700">
          {t('report.failed')}
        </span>
      )}
      <AnimatePresence>
        {open && (
          <ConfirmDialog
            emoji="🚩"
            title={t('report.title')}
            text={t('report.text')}
            options={REASONS.map((r) => ({ label: t(`report.${r}`), variant: 'white' as const, onClick: () => void send(r) }))}
            onCancel={() => setOpen(false)}
          />
        )}
      </AnimatePresence>
    </span>
  );
}
