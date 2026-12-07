import { Check, Download, LoaderCircle } from 'lucide-react';
import { useState } from 'react';
import { Button3D, type ButtonVariant } from './Button3D';
import { useT } from '../../hooks/useLang';

interface DownloadButtonProps {
  label: string;
  /** Does the actual download; errors show a short message instead of crashing. */
  onDownload: () => Promise<void>;
  variant?: ButtonVariant;
  className?: string;
  compact?: boolean;
  disabled?: boolean;
}

/** Download button with "preparing…" / "done ✅" feedback. */
export function DownloadButton({ label, onDownload, variant = 'white', className = '', compact = false, disabled = false }: DownloadButtonProps) {
  const t = useT();
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');

  const run = async () => {
    setState('busy');
    try {
      await onDownload();
      setState('done');
      setTimeout(() => setState('idle'), 2500);
    } catch {
      setState('error');
      setTimeout(() => setState('idle'), 3000);
    }
  };

  const icon =
    state === 'busy' ? (
      <LoaderCircle className="size-6 animate-spin" aria-hidden />
    ) : state === 'done' ? (
      <Check className="size-6" strokeWidth={3} aria-hidden />
    ) : (
      <Download className="size-6" aria-hidden />
    );
  const text = state === 'busy' ? t('download.busy') : state === 'done' ? t('download.done') : state === 'error' ? t('download.error') : label;

  return (
    <Button3D variant={variant} onClick={run} disabled={disabled || state === 'busy'} className={className} aria-label={compact ? label : undefined}>
      {icon}
      <span className={compact ? 'hidden sm:inline' : ''}>{text}</span>
    </Button3D>
  );
}
