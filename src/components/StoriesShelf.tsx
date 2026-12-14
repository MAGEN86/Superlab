import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLang, useT } from '../hooks/useLang';
import { animalName } from '../i18n/options';
import { downloadStoryPdf } from '../services/download';
import { deleteStory, loadStories, subscribeLocalData } from '../services/storage';
import type { Hero, Story } from '../types/hero';
import { Button3D } from './ui/Button3D';
import { ConfirmBubble } from './ui/ConfirmBubble';
import { DownloadButton } from './ui/DownloadButton';
import { LabGuide } from './ui/LabGuide';

interface StoriesShelfProps {
  heroes: Hero[];
  /** Open a saved book (to read it and hear it read aloud). */
  onRead: (story: Story, hero: Hero) => void;
  /** "New story": the chosen hero's story form. */
  onNewStory: (hero: Hero) => void;
  /** No heroes yet: into the lab to make one. */
  onCreateHero: () => void;
  /** Show "who is the story's hero?" (its own screen, so the phone's back button returns to the shelf). */
  picking?: boolean;
  /** "📖 new story!" was tapped → the hero picker. */
  onPick: () => void;
  /** Leave the hero picker (back to the shelf). */
  onBack: () => void;
}

/** The books whose main hero is still in the gallery (a deleted hero takes its books with it). */
function shelfStories(heroes: Hero[]): Story[] {
  const ids = new Set(heroes.map((h) => h.id));
  return loadStories().filter((s) => ids.has(s.heroId));
}

/**
 * "📚 My stories" (from the home screen): every book on one shelf – open it to read and listen, download, delete –
 * and "📖 new story": first the child picks the story's hero, then the usual story form.
 */
export function StoriesShelf({ heroes, onRead, onNewStory, onCreateHero, picking = false, onPick, onBack }: StoriesShelfProps) {
  const t = useT();
  const lang = useLang();
  // Read from storage on every render (a memory copy – cheap); `version` re-renders when the stored books change.
  const [, setVersion] = useState(0);
  const stories = shelfStories(heroes);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const closeConfirm = useCallback(() => setConfirmId(null), []);
  const pickTips = useMemo(() => [t('stories.pickTip')], [t]);
  // Books from the cloud copy (it arrives a moment after the lab opens) join the shelf.
  useEffect(() => subscribeLocalData(() => setVersion((v) => v + 1)), []);

  const heroOf = (story: Story) => heroes.find((h) => h.id === story.heroId) as Hero;

  if (picking) {
    return (
      <div className="mx-auto flex max-w-4xl flex-col gap-5">
        <Button3D variant="white" onClick={onBack} className="self-start">
          <ArrowRight className="size-6 ltr:-scale-x-100" aria-hidden />
          {t('stories.backToShelf')}
        </Button3D>
        <h2 className="font-display text-center text-3xl font-black">{t('stories.pickTitle')}</h2>
        <LabGuide tips={pickTips} />
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
          {heroes.map((hero) => (
            <li key={hero.id}>
              <motion.button
                type="button"
                onClick={() => onNewStory(hero)}
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.95 }}
                transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                className="card-comic flex h-full w-full min-w-0 flex-col gap-2 p-2 sm:p-3"
                aria-label={t('stories.pickHero', { name: hero.name })}
              >
                {/* The whole name, on two lines when long (never cut with "…"); room for two lines keeps the pictures in line. */}
                <span className="font-display grid min-h-[3.25rem] place-items-center rounded-xl border-2 border-lab-ink bg-lab-yellow px-2 py-1 text-base leading-tight font-black text-balance break-words sm:min-h-[3.9rem] sm:text-xl">
                  {hero.name}
                </span>
                <img src={hero.imageUrl} alt="" className="aspect-square w-full rounded-2xl object-cover" />
                <span className="text-center text-xs leading-snug font-bold text-balance min-[400px]:text-sm sm:text-base">
                  {hero.animals[0].emoji} {animalName(hero.animals[0], lang)} ➕ {hero.animals[1].emoji} {animalName(hero.animals[1], lang)}
                </span>
              </motion.button>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-5">
      <h2 className="font-display text-2xl font-black sm:text-3xl">{t('stories.title', { count: stories.length })}</h2>

      {heroes.length === 0 ? (
        <div className="card-comic mx-auto flex max-w-lg flex-col items-center gap-4 p-8 text-center">
          <span className="text-7xl" aria-hidden>
            📚
          </span>
          <p className="text-lg font-bold">{t('stories.noHeroes')}</p>
          <Button3D variant="pink" size="lg" onClick={onCreateHero}>
            {t('gallery.toLab')}
          </Button3D>
        </div>
      ) : (
        <motion.button
          type="button"
          onClick={onPick}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.96 }}
          transition={{ type: 'spring', stiffness: 300, damping: 20 }}
          className="flex min-h-[80px] items-center justify-center gap-3 rounded-3xl border-[3px] border-lab-ink bg-lab-sky p-3 shadow-pop sm:min-h-[110px] sm:gap-4 sm:p-5"
        >
          <span className="text-5xl sm:text-6xl" aria-hidden>
            📖
          </span>
          <span className="font-display text-2xl font-black sm:text-3xl">{t('stories.newStory')}</span>
        </motion.button>
      )}

      {heroes.length > 0 && stories.length === 0 && <p className="text-center text-lg font-bold text-lab-ink/70">{t('stories.empty')}</p>}

      {stories.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
          <AnimatePresence>
            {stories.map((s) => {
              const hero = heroOf(s);
              const names = s.friend ? t('stories.heroes', { a: hero.name, b: s.friend.name }) : hero.name;
              return (
                <motion.li
                  key={s.id}
                  layout
                  initial={{ scale: 0.8, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.5, opacity: 0, rotate: -10 }}
                  transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                  className="card-comic flex min-w-0 flex-col gap-2 p-2 sm:gap-3 sm:p-3"
                >
                  <button type="button" onClick={() => onRead(s, hero)} className="group flex min-w-0 flex-col gap-2 text-start" aria-label={t('hub.openBook', { title: s.title })}>
                    <span className="relative overflow-hidden rounded-xl border-2 border-lab-ink/30">
                      <img src={s.pages[0]?.imageUrl} alt="" className="aspect-square w-full object-cover transition-transform group-hover:scale-105" />
                      <img
                        src={hero.imageUrl}
                        alt=""
                        className="absolute bottom-1.5 end-1.5 size-10 rounded-full border-[3px] border-white object-cover shadow-md sm:size-14"
                      />
                    </span>
                    <span className="font-display text-base leading-snug font-black break-words sm:text-xl">📖 {s.title}</span>
                    <span className="text-xs leading-snug font-bold break-words text-lab-purple sm:text-sm">🦸 {names}</span>
                    <span className="text-xs text-lab-ink/60 sm:text-sm">{t('hub.pages', { count: s.pages.length })}</span>
                  </button>
                  <ConfirmBubble
                    open={confirmId === s.id}
                    question={t('stories.deleteQuestion', { title: s.title })}
                    confirmLabel={t('gallery.deleteYes')}
                    cancelLabel={t('common.cancel')}
                    onConfirm={() => {
                      setConfirmId(null);
                      deleteStory(s.id);
                      setVersion((v) => v + 1);
                    }}
                    onCancel={closeConfirm}
                    tail="end"
                    className="mt-auto flex flex-wrap gap-2"
                  >
                    <Button3D variant="yellow" onClick={() => onRead(s, hero)} className="basis-full px-2">
                      {t('stories.read')}
                    </Button3D>
                    <DownloadButton
                      label={t('hub.downloadPdf')}
                      compact
                      className="flex-1 px-2"
                      onDownload={() => downloadStoryPdf(s, hero, s.friend ? (heroes.find((h) => h.id === s.friend?.heroId) ?? null) : null)}
                    />
                    <Button3D
                      variant="white"
                      onClick={() => setConfirmId(confirmId === s.id ? null : s.id)}
                      aria-label={t('hub.deleteBook', { title: s.title })}
                      aria-expanded={confirmId === s.id}
                      className="flex-1 px-2 sm:flex-none sm:px-4"
                    >
                      <Trash2 className="size-6" aria-hidden />
                    </Button3D>
                  </ConfirmBubble>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      )}
    </div>
  );
}
