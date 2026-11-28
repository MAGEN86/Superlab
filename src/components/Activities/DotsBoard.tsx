import { AnimatePresence, motion } from 'framer-motion';
import { Printer } from 'lucide-react';
import { useEffect, useState } from 'react';
import { dotToDotPage, type DotLevel } from '../../services/activityPages';
import { downloadImage } from '../../services/download';
import { printImage } from '../../services/print';
import type { Hero } from '../../types/hero';
import { Button3D } from '../ui/Button3D';
import { DownloadButton } from '../ui/DownloadButton';

const LEVELS: readonly { id: DotLevel; emoji: string; label: string }[] = [
  { id: 'easy', emoji: '🐣', label: 'קל' },
  { id: 'medium', emoji: '🦊', label: 'בינוני' },
  { id: 'hard', emoji: '🦁', label: 'אלופים' },
];

/** Numbered dot-to-dot page of the hero: pick a level, print or download. */
export function DotsBoard({ hero }: { hero: Hero }) {
  const [level, setLevel] = useState<DotLevel>('easy');
  const [page, setPage] = useState<{ level: DotLevel; url: string; dots: number } | null>(null);
  const [failed, setFailed] = useState<DotLevel | null>(null);
  const [peek, setPeek] = useState(false);
  const loading = page?.level !== level && failed !== level;

  useEffect(() => {
    let alive = true;
    dotToDotPage(hero, level)
      .then((result) => alive && setPage({ level, ...result }))
      .catch(() => alive && setFailed(level));
    return () => {
      alive = false;
    };
  }, [hero, level]);

  const title = `חיבור נקודות – ${hero.name}`;

  return (
    <div className="flex flex-col gap-4 lg:flex-row-reverse lg:items-start">
      <div className="card-comic order-last flex flex-col gap-3 p-3 lg:order-none lg:w-64">
        <p className="text-center text-lg font-black">🔢 כמה נקודות?</p>
        <div className="grid grid-cols-3 gap-2 lg:grid-cols-1">
          {LEVELS.map((l) => (
            <motion.button
              key={l.id}
              type="button"
              aria-pressed={level === l.id}
              onClick={() => setLevel(l.id)}
              whileTap={{ scale: 0.94 }}
              className={`flex min-h-[64px] items-center justify-center gap-2 rounded-2xl border-[3px] p-2 text-lg font-black ${
                level === l.id ? 'border-lab-ink bg-lab-sky shadow-pop-sm' : 'border-lab-ink/20 bg-white'
              }`}
            >
              <span className="text-3xl" aria-hidden>
                {l.emoji}
              </span>
              {l.label}
            </motion.button>
          ))}
        </div>
        <div className="flex flex-col gap-2 border-t-2 border-dashed border-lab-ink/20 pt-3">
          <Button3D variant="green" disabled={!page || loading} onClick={() => page && printImage(page.url, title)}>
            <Printer className="size-6" aria-hidden />
            הדפסה
          </Button3D>
          <DownloadButton label="הורדה" disabled={!page || loading} onDownload={() => downloadImage(page!.url, title)} />
          <Button3D variant="white" onClick={() => setPeek((v) => !v)} aria-pressed={peek}>
            {peek ? '🙈 להסתיר' : '👀 מה יוצא?'}
          </Button3D>
          <AnimatePresence>
            {peek && (
              <motion.img
                src={hero.imageUrl}
                alt={`הפתרון: ${hero.name}`}
                initial={{ scale: 0.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.6, opacity: 0 }}
                className="mx-auto w-40 rounded-2xl border-[3px] border-lab-ink"
              />
            )}
          </AnimatePresence>
        </div>
      </div>

      <div className="relative mx-auto w-full flex-1" style={{ maxWidth: 'min(100%, calc((100svh - 190px) * 0.707))' }}>
        {page ? (
          <img
            src={page.url}
            alt={`דף חיבור נקודות של ${hero.name} עם ${page.dots} נקודות`}
            className={`aspect-[1240/1754] w-full rounded-2xl border-4 border-lab-ink bg-white shadow-soft transition-opacity ${loading ? 'opacity-40' : ''}`}
          />
        ) : (
          <div className="aspect-[1240/1754] w-full rounded-2xl border-4 border-lab-ink bg-white" />
        )}
        {(loading || failed === level) && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-xl font-black">
            {failed === level ? (
              <span>😅 לא הצלחנו להכין את הדף. נסו שוב.</span>
            ) : (
              <>
                <motion.span className="text-6xl" animate={{ y: [0, -12, 0] }} transition={{ repeat: Infinity, duration: 0.9 }} aria-hidden>
                  ✏️
                </motion.span>
                מסדרים את הנקודות...
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
