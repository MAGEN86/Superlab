import { AnimatePresence, motion } from 'framer-motion';
import { Trash2 } from 'lucide-react';
import { useCallback, useState } from 'react';
import { useAppConfig } from '../../hooks/useAppConfig';
import { downloadHeroImage } from '../../services/download';
import type { Hero } from '../../types/hero';
import { DownloadButton } from '../ui/DownloadButton';
import { Button3D } from '../ui/Button3D';
import { ConfirmBubble } from '../ui/ConfirmBubble';
import { useLang, useT } from '../../hooks/useLang';
import { animalName } from '../../i18n/options';

interface GalleryProps {
  heroes: Hero[];
  onOpen: (hero: Hero) => void;
  onAdventure: (hero: Hero) => void;
  onDelete: (hero: Hero) => void;
  onCreate: () => void;
}

/** Grid of saved heroes with open / adventure / delete (a speech bubble asks "are you sure?" first). */
export function Gallery({ heroes, onOpen, onAdventure, onDelete, onCreate }: GalleryProps) {
  const t = useT();
  const lang = useLang();
  const { features } = useAppConfig();
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const closeConfirm = useCallback(() => setConfirmId(null), []);

  if (heroes.length === 0) {
    return (
      <div className="card-comic mx-auto flex max-w-lg flex-col items-center gap-4 p-8 text-center">
        <span className="text-7xl" aria-hidden>
          🖼️
        </span>
        <h2 className="font-display text-3xl font-black">{t('gallery.emptyTitle')}</h2>
        <p className="text-lg">{t('gallery.emptyText')}</p>
        <Button3D variant="pink" size="lg" onClick={onCreate}>
          {t('gallery.toLab')}
        </Button3D>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <h2 className="font-display text-2xl font-black sm:text-3xl">{t('gallery.title', { count: heroes.length })}</h2>
      {/* Two per row already on phones – more heroes on one screen */}
      <ul className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
        <AnimatePresence>
          {heroes.map((hero) => (
            <motion.li
              key={hero.id}
              layout
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.5, opacity: 0, rotate: -10 }}
              transition={{ type: 'spring', stiffness: 300, damping: 20 }}
              className="card-comic flex min-w-0 flex-col gap-2 p-2 sm:gap-3 sm:p-3"
            >
              <button
                type="button"
                onClick={() => onOpen(hero)}
                className="flex flex-col gap-2"
                aria-label={t('gallery.open', { name: hero.name })}
              >
                {/* The whole name, on two lines when long (never cut with "…"); room for two lines keeps the pictures in line. */}
                <span className="font-display grid min-h-[3.25rem] place-items-center rounded-xl border-2 border-lab-ink bg-lab-yellow px-2 py-1 text-base leading-tight font-black text-balance break-words sm:min-h-[3.9rem] sm:text-xl">
                  {hero.name}
                </span>
                <span className="overflow-hidden rounded-2xl">
                  <img src={hero.imageUrl} alt="" className="aspect-square w-full object-cover transition-transform hover:scale-105" />
                </span>
              </button>
              <p className="text-center text-xs leading-snug font-bold text-balance min-[400px]:text-sm sm:text-lg">
                {hero.animals[0].emoji} {animalName(hero.animals[0], lang)} ➕ {hero.animals[1].emoji} {animalName(hero.animals[1], lang)}
              </p>
              <ConfirmBubble
                open={confirmId === hero.id}
                question={t('gallery.deleteQuestion', { name: hero.name })}
                confirmLabel={t('gallery.deleteYes')}
                cancelLabel={t('common.cancel')}
                onConfirm={() => {
                  setConfirmId(null);
                  onDelete(hero);
                }}
                onCancel={closeConfirm}
                tail="end"
                className="mt-auto flex flex-wrap gap-2 sm:flex-nowrap"
              >
                {features.story && (
                  <Button3D variant="pink" onClick={() => onAdventure(hero)} className="basis-full px-2 sm:flex-1 sm:basis-auto">
                    {t('gallery.story')}
                  </Button3D>
                )}
                <DownloadButton label={t('common.download')} compact className="flex-1 px-2 sm:flex-none sm:px-5" onDownload={() => downloadHeroImage(hero)} />
                <Button3D
                  variant="white"
                  onClick={() => setConfirmId(confirmId === hero.id ? null : hero.id)}
                  aria-label={t('gallery.delete', { name: hero.name })}
                  aria-expanded={confirmId === hero.id}
                  className="flex-1 px-2 sm:flex-none sm:px-5"
                >
                  <Trash2 className="size-6" aria-hidden />
                </Button3D>
              </ConfirmBubble>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </div>
  );
}
