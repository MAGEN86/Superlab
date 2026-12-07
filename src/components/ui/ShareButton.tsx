import { Share2 } from 'lucide-react';
import { useState } from 'react';
import { shareFiles, type SharePack } from '../../services/share';
import { Button3D, type ButtonVariant } from './Button3D';
import { useT } from '../../hooks/useLang';

interface ShareButtonProps {
  label: string;
  /** Builds the files + message only when tapped (pictures are made on demand). */
  getPack: () => Promise<SharePack>;
  variant?: ButtonVariant;
  className?: string;
}

/** "📤 שיתוף" – the phone's share sheet (WhatsApp…) with the picture(s) and a short message. */
export function ShareButton({ label, getPack, variant = 'white', className = '' }: ShareButtonProps) {
  const t = useT();
  const [state, setState] = useState<'idle' | 'busy' | 'downloaded' | 'failed'>('idle');
  return (
    <span className="flex flex-col items-center gap-1">
      <Button3D
        variant={variant}
        disabled={state === 'busy'}
        className={className}
        onClick={async () => {
          setState('busy');
          try {
            const result = await shareFiles(await getPack());
            setState(result === 'downloaded' ? 'downloaded' : 'idle');
          } catch {
            setState('failed');
          }
        }}
      >
        <Share2 className="size-6" aria-hidden />
        {state === 'busy' ? t('share.busy') : label}
      </Button3D>
      {state === 'downloaded' && <span className="text-xs font-bold text-lab-ink/60">{t('share.downloaded')}</span>}
      {state === 'failed' && (
        <span role="alert" className="text-xs font-bold text-red-700">
          {t('share.failed')}
        </span>
      )}
    </span>
  );
}
