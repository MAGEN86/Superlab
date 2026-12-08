import { motion } from 'framer-motion';
import { useEffect } from 'react';
import { Button3D, type ButtonVariant } from './Button3D';
import { DIALOG_ATTR, toBody } from './dialogLayer';
import { useT } from '../../hooks/useLang';

export interface ConfirmOption {
  label: string;
  variant: ButtonVariant;
  onClick: () => void;
}

interface ConfirmDialogProps {
  emoji: string;
  title: string;
  text: string;
  options: readonly ConfirmOption[];
  onCancel: () => void;
}

/** Kid-friendly "are you sure?" pop-up with big choices. Escape / tapping outside = cancel. */
export function ConfirmDialog({ emoji, title, text, options, onCancel }: ConfirmDialogProps) {
  const t = useT();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCancel();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  return toBody(
    <motion.div
      {...DIALOG_ATTR}
      className="fixed inset-0 z-50 flex items-center justify-center bg-lab-ink/60 p-4 backdrop-blur-sm"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onCancel}
    >
      <motion.div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-text"
        initial={{ scale: 0.8, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 22 }}
        onClick={(e) => e.stopPropagation()}
        className="card-comic flex max-h-full w-full max-w-md flex-col items-center gap-4 overflow-y-auto p-6 text-center"
      >
        <span className="text-6xl" aria-hidden>
          {emoji}
        </span>
        <h2 id="confirm-title" className="font-display text-3xl font-black">
          {title}
        </h2>
        <p id="confirm-text" className="text-lg">
          {text}
        </p>
        <div className="flex w-full flex-col gap-2">
          {options.map((o) => (
            <Button3D key={o.label} variant={o.variant} onClick={o.onClick} className="w-full">
              {o.label}
            </Button3D>
          ))}
          <Button3D variant="white" onClick={onCancel} className="w-full" autoFocus>
            {t('common.cancel')}
          </Button3D>
        </div>
      </motion.div>
    </motion.div>,
  );
}
