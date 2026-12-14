import { motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { useLang, useT } from '../../hooks/useLang';
import { certificateImage, certificatePdf, certificateText, drawCertificate } from '../../services/certificate';
import { safeFileName, saveFile } from '../../services/download';
import { printImage } from '../../services/print';
import { shareFiles } from '../../services/share';
import { shareLink } from '../../services/source';
import { playSound } from '../../services/sound';
import { loadStories } from '../../services/storage';
import type { Hero } from '../../types/hero';
import type { KidProfile } from '../../types/profile';
import { Button3D } from './Button3D';
import { DIALOG_ATTR, toBody } from './dialogLayer';

interface CertificateDialogProps {
  profile: KidProfile;
  heroes: readonly Hero[];
  /** No nickname yet → "🧑‍🔬 לבחור כינוי" opens the profile. */
  onPickName: () => void;
  onClose: () => void;
}

/** 🏅 "התעודה שלי": the certificate (services/certificate.ts) with print / PDF download / share. Free – no AI. */
export function CertificateDialog({ profile, heroes, onPickName, onClose }: CertificateDialogProps) {
  const t = useT();
  const lang = useLang();
  const [drawn, setDrawn] = useState<{ canvas: HTMLCanvasElement; image: string } | null>(null);
  const image = drawn?.image ?? null;
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const name = profile.name;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (!name) return;
    let alive = true;
    const text = certificateText(profile, { heroes: heroes.length, books: loadStories().length }, lang);
    drawCertificate(text, profile.emoji ?? '🧑‍🔬', heroes, lang)
      .then((canvas) => {
        if (!alive) return;
        setDrawn({ canvas, image: certificateImage(canvas) });
        playSound('fanfare');
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [name, profile, heroes, lang]);

  const fileBase = safeFileName(t('cert.fileName', { name: name ?? '' }), 'certificate');
  const run = (job: () => Promise<unknown>) => async () => {
    if (busy) return;
    setBusy(true);
    try {
      await job();
    } catch {
      // the child can simply try again
    } finally {
      setBusy(false);
    }
  };
  const pdf = (canvas: HTMLCanvasElement) => certificatePdf(canvas, t('cert.alt', { name: name ?? '' }), lang);

  return toBody(
    <motion.div
      {...DIALOG_ATTR}
      className="fixed inset-0 z-50 flex items-center justify-center bg-lab-ink/60 p-3 backdrop-blur-sm sm:p-4"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cert-title"
        initial={{ scale: 0.85, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 24 }}
        onClick={(e) => e.stopPropagation()}
        className="card-comic flex max-h-full w-full max-w-3xl flex-col items-center gap-4 overflow-y-auto p-4 text-center sm:p-6"
      >
        <h2 id="cert-title" className="font-display text-2xl font-black sm:text-3xl">
          <span aria-hidden>🏅 </span>
          {t('cert.windowTitle')}
        </h2>

        {!name ? (
          <>
            <p className="text-lg font-bold">{t('cert.needName')}</p>
            <Button3D variant="purple" onClick={onPickName}>
              {t('cert.pickName')}
            </Button3D>
          </>
        ) : failed ? (
          <p role="alert" className="text-lg font-bold">
            {t('cert.failed')}
          </p>
        ) : !image ? (
          <p role="status" className="flex aspect-[1754/1240] w-full items-center justify-center rounded-2xl bg-lab-mist text-lg font-bold">
            <motion.span aria-hidden className="me-2 inline-block text-3xl" animate={{ rotate: 360 }} transition={{ duration: 1.6, repeat: Infinity, ease: 'linear' }}>
              🏅
            </motion.span>
            {t('cert.making')}
          </p>
        ) : (
          <>
            <img src={image} alt={t('cert.alt', { name })} draggable={false} className="w-full rounded-2xl border-[3px] border-lab-ink/20 shadow-soft" />
            <div className="grid w-full gap-2 sm:grid-cols-3">
              <Button3D variant="yellow" disabled={busy} onClick={run(() => printImage(image, t('cert.alt', { name })))}>
                {t('cert.print')}
              </Button3D>
              <Button3D variant="sky" disabled={busy} onClick={run(async () => saveFile(await pdf(drawn!.canvas), `${fileBase}.pdf`))}>
                {t('cert.download')}
              </Button3D>
              <Button3D
                variant="pink"
                disabled={busy}
                onClick={run(async () => {
                  const link = shareLink();
                  return shareFiles({
                    files: [{ blob: await pdf(drawn!.canvas), name: `${fileBase}.pdf` }],
                    title: t('cert.alt', { name }),
                    text: `${t('cert.shareText', { name })}${link ? `\n🧪 ${link}` : ''}`,
                  });
                })}
              >
                {t('cert.share')}
              </Button3D>
            </div>
          </>
        )}
        <Button3D variant="white" onClick={onClose} className="w-full sm:w-auto">
          <span aria-hidden>✖️ </span>
          {t('common.close')}
        </Button3D>
      </motion.div>
    </motion.div>,
  );
}
