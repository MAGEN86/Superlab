import { motion } from 'framer-motion';
import { ArrowRight, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { deleteStory, loadStories } from '../services/storage';
import type { Hero, Story } from '../types/hero';
import { StoryStudio } from './StoryStudio/StoryStudio';
import { Button3D } from './ui/Button3D';
import { VideoStudio } from './VideoStudio/VideoStudio';

interface AdventureHubProps {
  hero: Hero;
  onBack: () => void;
}

type Mode = { name: 'menu' } | { name: 'story'; story?: Story } | { name: 'video' };

/** Stage 2: choose an illustrated story or a short video for the hero; reopen saved stories. */
export function AdventureHub({ hero, onBack }: AdventureHubProps) {
  const [mode, setMode] = useState<Mode>({ name: 'menu' });
  const [stories, setStories] = useState<Story[]>(() => loadStories(hero.id));
  const refresh = () => setStories(loadStories(hero.id));
  const backToMenu = () => {
    refresh();
    setMode({ name: 'menu' });
  };

  if (mode.name === 'story') {
    return <StoryStudio key={mode.story?.id ?? 'new'} hero={hero} initialStory={mode.story} onBack={backToMenu} onSaved={refresh} />;
  }
  if (mode.name === 'video') {
    return <VideoStudio hero={hero} onBack={backToMenu} />;
  }

  const tracks = [
    { emoji: '📖', title: 'סיפור מאויר', text: 'ספר קטן עם ציורים והקראה', color: 'bg-lab-sky', onClick: () => setMode({ name: 'story' }) },
    { emoji: '🎬', title: 'סרטון קצר', text: 'הגיבור עף, רוקד ומנצח!', color: 'bg-lab-pink text-white', onClick: () => setMode({ name: 'video' }) },
  ];

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <div className="card-comic flex flex-col items-center gap-4 p-5 text-center sm:flex-row sm:text-start">
        <img src={hero.imageUrl} alt="" className="size-28 rounded-2xl border-[3px] border-lab-ink object-cover sm:size-32" />
        <div>
          <h2 className="font-display text-3xl font-black">🗺️ ההרפתקה של {hero.name}</h2>
          <p className="text-lg">מה נעשה עם הגיבור?</p>
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        {tracks.map((t) => (
          <motion.button
            key={t.title}
            type="button"
            onClick={t.onClick}
            whileHover={{ scale: 1.03, rotate: -1 }}
            whileTap={{ scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 300, damping: 20 }}
            className={`flex min-h-[200px] flex-col items-center justify-center gap-2 rounded-3xl border-[3px] border-lab-ink p-6 text-center shadow-pop ${t.color}`}
          >
            <span className="text-7xl" aria-hidden>
              {t.emoji}
            </span>
            <span className="font-display text-3xl font-black">{t.title}</span>
            <span className="text-lg font-bold opacity-90">{t.text}</span>
          </motion.button>
        ))}
      </div>

      {stories.length > 0 && (
        <section className="card-comic flex flex-col gap-3 p-5">
          <h3 className="font-display text-2xl font-black">📚 הסיפורים של {hero.name}</h3>
          <ul className="flex flex-col gap-3">
            {stories.map((s) => (
              <li key={s.id} className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setMode({ name: 'story', story: s })}
                  className="flex min-h-[60px] flex-1 items-center gap-3 rounded-2xl border-[3px] border-lab-ink/30 bg-lab-cream p-2 text-start font-bold hover:bg-lab-yellow"
                >
                  <img src={s.pages[0]?.imageUrl} alt="" className="h-12 w-20 rounded-xl object-cover" />
                  <span className="text-lg">{s.title}</span>
                  <span className="ms-auto text-sm text-lab-ink/60">{s.pages.length} עמודים</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    deleteStory(s.id);
                    refresh();
                  }}
                  aria-label={`מחק את הסיפור ${s.title}`}
                  className="flex size-[52px] shrink-0 items-center justify-center rounded-2xl border-[3px] border-lab-ink/30 bg-white hover:bg-lab-orange/40"
                >
                  <Trash2 className="size-6" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Button3D variant="white" onClick={onBack} className="self-start">
        {/* "Back" points right in RTL */}
        <ArrowRight className="size-6" aria-hidden />
        חזרה לכרטיס
      </Button3D>
    </div>
  );
}
