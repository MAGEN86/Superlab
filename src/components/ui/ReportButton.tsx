import { AnimatePresence } from 'framer-motion';
import { Flag } from 'lucide-react';
import { useState } from 'react';
import { reportContent, type ContentReport, type ReportReason } from '../../services/notices';
import { Button3D } from './Button3D';
import { ConfirmDialog } from './ConfirmDialog';

const REASONS: { id: ReportReason; label: string }[] = [
  { id: 'scary', label: '😱 זה מפחיד' },
  { id: 'inappropriate', label: '🙈 זה לא מתאים לילדים' },
  { id: 'wrong', label: '🤔 משהו לא בסדר בציור או בטקסט' },
  { id: 'other', label: '✏️ משהו אחר' },
];

interface ReportButtonProps {
  /** What is reported – built when a reason is chosen (e.g. the page that is open right now). */
  getReport: () => ContentReport;
  className?: string;
}

/** 🚩 "דיווח" – lets a child or parent flag an AI picture / text; the owner gets it on Telegram with the picture. */
export function ReportButton({ getReport, className = '' }: ReportButtonProps) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<'idle' | 'busy' | 'sent' | 'failed'>('idle');

  const send = async (reason: ReportReason) => {
    setOpen(false);
    setState('busy');
    setState((await reportContent(getReport(), reason)) ? 'sent' : 'failed');
  };

  return (
    <span className="flex flex-col items-center gap-1">
      <Button3D variant="white" onClick={() => setOpen(true)} disabled={state === 'busy' || state === 'sent'} className={`text-base ${className}`}>
        <Flag className="size-5" aria-hidden />
        {state === 'busy' ? 'שולחים...' : state === 'sent' ? 'דווח – תודה!' : 'דיווח'}
      </Button3D>
      {state === 'sent' && <span className="text-xs font-bold text-lab-ink/60">💜 תודה! מבוגר יבדוק את זה.</span>}
      {state === 'failed' && (
        <span role="alert" className="text-xs font-bold text-red-700">
          😕 הדיווח לא נשלח. נסו שוב.
        </span>
      )}
      <AnimatePresence>
        {open && (
          <ConfirmDialog
            emoji="🚩"
            title="משהו לא בסדר?"
            text="ספרו לנו מה קרה, ומבוגר מהמעבדה יבדוק את זה."
            options={REASONS.map((r) => ({ label: r.label, variant: 'white' as const, onClick: () => void send(r.id) }))}
            onCancel={() => setOpen(false)}
          />
        )}
      </AnimatePresence>
    </span>
  );
}
