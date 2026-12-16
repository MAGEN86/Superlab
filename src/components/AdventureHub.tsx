import { motion } from 'framer-motion';
import { ArrowRight, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useBackLayer } from '../hooks/useBackLayer';
import { FEATURES } from '../config/features';
import { downloadStoryPdf } from '../services/download';
import { deleteStory, loadHeroes, loadStories, subscribeLocalData } from '../services/storage';
import { pendingBook } from '../services/pendingWork';
import type { Hero, Story } from '../types/hero';
import { StoryStudio } from './StoryStudio/StoryStudio';
import { Button3D } from './ui/Button3D';
import { DownloadButton } from './ui/DownloadButton';
import { VideoStudio } from './VideoStudio/VideoStudio';
import { useT } from '../hooks/useLang';

interface AdventureHubProps {
  hero: Hero;
  onBack: () => void;
  /** Open another hero's books (its book is still being made and goes on there). */
  onOpenHero?: (hero: Hero) => void;
  /** Came from "📚 my stories": open this book right away … */
  initialStory?: Story;
  /** … or the new-story form right away; "back" then returns to the shelf (not to this hero's menu). */
  direct?: boolean;
}

type Mode = { name: 'menu' } | { name: 'story'; story?: Story } | { name: 'video' };

/** The hero's stories: start a new picture book or reopen a saved one. (Video is frozen – see FEATURES.) */
export function AdventureHub({ hero, onBack, onOpenHero, initialStory, direct = false }: AdventureHubProps) {
  const t = useT();
  const [stories, setStories] = useState<Story[]>(() => loadStories(hero.id));
  // No saved stories yet → go straight to "new story" (one less screen). A book of this hero still being made → there too.
  const [mode, setMode] = useState<Mode>(() =>
    initialStory ? { name: 'story', story: initialStory } : direct || stories.length === 0 || pendingBook()?.heroId === hero.id ? { name: 'story' } : { name: 'menu' },
  );
  const [confirmId, setConfirmId] = useState<string | null>(null);
  /** A book / the new-story form opened from this menu: the phone's "back" returns to the menu. */
  const [fromMenu, setFromMenu] = useState(false);
  const openMode = (next: Mode) => {
    setFromMenu(true);
    setMode(next);
  };
  const refresh = () => setStories(loadStories(hero.id));
  // Books from the cloud copy (it arrives a moment after the lab opens) join the shelf.
  useEffect(() => subscribeLocalData(() => setStories(loadStories(hero.id))), [hero.id]);
  const backToMenu = () => {
    const list = loadStories(hero.id);
    setStories(list);
    if (direct || initialStory || list.length === 0) onBack();
    else setMode({ name: 'menu' });
  };

  useBackLayer(fromMenu && mode.name !== 'menu', () => {
    setStories(loadStories(hero.id));
    setMode({ name: 'menu' });
  });

  /** A shared book on the friend's shelf still belongs to its own hero (the main hero of the book). */
  const ownerOf = (story: Story): Hero => (story.heroId === hero.id ? hero : (loadHeroes().find((h) => h.id === story.heroId) ?? hero));
  /** The friend's saved hero in a shared book (its picture goes on the PDF cover), if still in the gallery. */
  const friendOf = (story: Story): Hero | null => (story.friend ? (loadHeroes().find((h) => h.id === story.friend?.heroId) ?? null) : null);

  if (mode.name === 'story') {
    return <StoryStudio key={mode.story?.id ?? 'new'} hero={mode.story ? ownerOf(mode.story) : hero} initialStory={mode.story} onBack={backToMenu} onSaved={refresh} onOpenPendingBook={onOpenHero} />;
  }
  if (mode.name === 'video' && FEATURES.video) {
    return <VideoStudio hero={hero} onBack={backToMenu} />;
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <Button3D variant="white" onClick={onBack} className="self-start">
        <ArrowRight className="size-6 ltr:-scale-x-100" aria-hidden />
        {t('nav.backToHero')}
      </Button3D>

      <div className="card-comic flex flex-col items-center gap-4 p-5 text-center sm:flex-row sm:text-start">
        <img src={hero.imageUrl} alt="" className="size-24 rounded-2xl border-[3px] border-lab-ink object-cover sm:size-28" />
        <div className="flex-1">
          <h2 className="font-display text-3xl font-black">{t('hub.books', { name: hero.name })}</h2>
        </div>
      </div>

      <div className={`grid gap-4 ${FEATURES.video ? 'sm:grid-cols-2' : ''}`}>
        <motion.button
          type="button"
          onClick={() => openMode({ name: 'story' })}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.96 }}
          transition={{ type: 'spring', stiffness: 300, damping: 20 }}
          className="flex min-h-[80px] items-center justify-center gap-3 rounded-3xl border-[3px] border-lab-ink bg-lab-sky p-3 shadow-pop sm:min-h-[110px] sm:gap-4 sm:p-5"
        >
          <span className="text-5xl sm:text-6xl" aria-hidden>
            📖
          </span>
          <span className="font-display text-2xl font-black sm:text-3xl">{t('hub.newBook')}</span>
        </motion.button>
        {FEATURES.video && (
          <motion.button
            type="button"
            onClick={() => openMode({ name: 'video' })}
            whileTap={{ scale: 0.96 }}
            className="flex min-h-[80px] items-center justify-center gap-3 rounded-3xl border-[3px] border-lab-ink bg-lab-pink p-3 text-white shadow-pop sm:min-h-[110px] sm:gap-4 sm:p-5"
          >
            <span className="text-5xl sm:text-6xl" aria-hidden>
              🎬
            </span>
            <span className="font-display text-2xl font-black sm:text-3xl">{t('hub.video')}</span>
          </motion.button>
        )}
      </div>

      {stories.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2">
          {stories.map((s) => (
            <li key={s.id} className="card-comic flex flex-col gap-3 p-3">
              <button
                type="button"
                onClick={() => openMode({ name: 'story', story: s })}
                className="group flex flex-col gap-2 text-start"
                aria-label={t('hub.openBook', { title: s.title })}
              >
                <img src={s.pages[0]?.imageUrl} alt="" className="aspect-video w-full rounded-xl border-2 border-lab-ink/30 object-cover transition-transform group-hover:scale-[1.02]" />
                <span className="font-display text-xl font-black">📖 {s.title}</span>
                {s.friend && (
                  <span className="text-sm font-bold text-lab-purple">{t('hub.withFriend', { name: s.heroId === hero.id ? s.friend.name : ownerOf(s).name })}</span>
                )}
                <span className="text-sm text-lab-ink/60">{t('hub.pages', { count: s.pages.length })}</span>
              </button>
              <div className="flex gap-2">
                <Button3D variant="yellow" onClick={() => openMode({ name: 'story', story: s })} className="flex-1">
                  {t('hub.read')}
                </Button3D>
                <DownloadButton label={t('hub.downloadPdf')} compact onDownload={() => downloadStoryPdf(s, ownerOf(s), friendOf(s))} />
                {confirmId === s.id ? (
                  <Button3D
                    variant="orange"
                    onClick={() => {
                      deleteStory(s.id);
                      setConfirmId(null);
                      refresh();
                    }}
                    onBlur={() => setConfirmId(null)}
                  >
                    {t('common.sure')}
                  </Button3D>
                ) : (
                  <Button3D variant="white" onClick={() => setConfirmId(s.id)} aria-label={t('hub.deleteBook', { title: s.title })}>
                    <Trash2 className="size-6" aria-hidden />
                  </Button3D>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
