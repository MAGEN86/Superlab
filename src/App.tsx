import { AnimatePresence, motion } from 'framer-motion';
import { FlaskConical, Images, Settings } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { AdventureHub } from './components/AdventureHub';
import { Creator } from './components/Creator/Creator';
import { Gallery } from './components/Gallery/Gallery';
import { HeroCard } from './components/HeroCard/HeroCard';
import { ParentSettings } from './components/ParentSettings';
import { LabLoader } from './components/ui/LabLoader';
import { useHeroes } from './hooks/useHeroes';
import { generateHero, isMockMode } from './services/aiService';
import { loadSettings, saveSettings, type AppSettings } from './services/storage';
import type { Hero, HeroDraft } from './types/hero';

type View =
  | { name: 'create'; draft?: HeroDraft }
  | { name: 'card'; hero: Hero }
  | { name: 'gallery' }
  | { name: 'adventure'; hero: Hero };

function toDraft(hero: Hero): HeroDraft {
  const { animals, fusionLayout, artStyle, name, powers, outfit, colors, personality } = hero;
  return { animals, fusionLayout, artStyle, name, powers, outfit, colors, personality };
}

export default function App() {
  const { heroes, save, remove } = useHeroes();
  const [view, setView] = useState<View>({ name: 'create' });
  const [loadingEmojis, setLoadingEmojis] = useState<[string, string] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [settings, setSettings] = useState<AppSettings>(loadSettings);
  const [showSettings, setShowSettings] = useState(false);
  const mock = isMockMode();

  const updateSettings = (next: AppSettings) => {
    saveSettings(next);
    setSettings(next);
  };

  const runGeneration = async (draft: HeroDraft, options?: { id: string; variant: number }) => {
    setError(null);
    setLoadingEmojis([draft.animals[0].emoji, draft.animals[1].emoji]);
    try {
      const hero = await generateHero(draft, options);
      setView({ name: 'card', hero });
      if (!isMockMode() && hero.isMock) setError('✨ חלק מהקסם לא עבד הפעם, אז השתמשנו בציור הדגמה. אפשר לנסות "צור מחדש".');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setError('😅 אופס! משהו השתבש במעבדה. נסו שוב.');
    } finally {
      setLoadingEmojis(null);
    }
  };

  const isSaved = (hero: Hero) => heroes.some((h) => h.id === hero.id && h.variant === hero.variant);

  const saveCurrent = (hero: Hero) => {
    if (!save(hero)) setError('😬 אין מקום בגלריה. מחקו גיבור ישן ונסו שוב.');
  };

  const navButton = (target: 'create' | 'gallery', label: string, icon: ReactNode) => {
    const active = view.name === target;
    return (
      <button
        type="button"
        onClick={() => setView(target === 'create' ? { name: 'create' } : { name: 'gallery' })}
        aria-current={active ? 'page' : undefined}
        className={`flex min-h-[52px] items-center gap-2 rounded-2xl border-[3px] border-lab-ink px-3 text-base font-bold shadow-pop-sm transition-transform active:translate-y-0.5 sm:px-4 sm:text-lg ${
          active ? 'bg-lab-yellow' : 'bg-white'
        }`}
      >
        {icon}
        {label}
      </button>
    );
  };

  return (
    <div className="min-h-screen pb-12">
      <header className="sticky top-0 z-40 border-b-[3px] border-lab-ink bg-white/85 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <button type="button" onClick={() => setView({ name: 'create' })} className="flex items-center gap-2 text-start">
            <FlaskConical className="size-9 text-lab-purple" aria-hidden />
            <span className="font-display text-2xl font-black sm:text-3xl">מעבדת גיבורי-העל</span>
          </button>
          <nav className="flex items-center gap-2" aria-label="ניווט ראשי">
            {mock && (
              <span className="hidden rounded-full bg-lab-orange/20 px-3 py-1 text-sm font-bold md:inline" title="אין מפתחות API – הכל עובד בהדגמה">
                🎭 מצב הדגמה
              </span>
            )}
            {navButton('create', 'מעבדה', <span aria-hidden>🧪</span>)}
            <button
              type="button"
              onClick={() => setShowSettings(true)}
              aria-label="הגדרות הורים"
              title="הגדרות הורים"
              className="flex size-[52px] items-center justify-center rounded-2xl border-[3px] border-lab-ink/40 bg-white"
            >
              <Settings className="size-6" aria-hidden />
            </button>
            {navButton(
              'gallery',
              `גלריה (${heroes.length})`,
              <Images className="size-5" aria-hidden />,
            )}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pt-6">
        <AnimatePresence>
          {error && (
            <motion.p
              role="alert"
              initial={{ y: -10, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ opacity: 0 }}
              className="mb-4 rounded-2xl border-[3px] border-lab-ink bg-lab-orange/30 p-4 text-center text-lg font-bold"
            >
              {error}
            </motion.p>
          )}
        </AnimatePresence>

        {view.name === 'create' && (
          <Creator key={view.draft ? 'edit' : 'new'} initial={view.draft} onLaunch={(draft) => runGeneration(draft)} />
        )}

        {view.name === 'card' && (
          <HeroCard
            hero={view.hero}
            saved={isSaved(view.hero)}
            onSave={() => saveCurrent(view.hero)}
            onRegenerate={() => runGeneration(toDraft(view.hero), { id: view.hero.id, variant: view.hero.variant + 1 })}
            onEdit={() => setView({ name: 'create', draft: toDraft(view.hero) })}
            onContinue={() => {
              if (!isSaved(view.hero)) saveCurrent(view.hero);
              setView({ name: 'adventure', hero: view.hero });
            }}
          />
        )}

        {view.name === 'gallery' && (
          <Gallery
            heroes={heroes}
            onOpen={(hero) => setView({ name: 'card', hero })}
            onAdventure={(hero) => setView({ name: 'adventure', hero })}
            onDelete={(hero) => remove(hero.id)}
            onCreate={() => setView({ name: 'create' })}
          />
        )}

        {view.name === 'adventure' && (
          <AdventureHub hero={view.hero} onBack={() => setView({ name: 'card', hero: view.hero })} />
        )}
      </main>

      <AnimatePresence>{loadingEmojis && <LabLoader emojis={loadingEmojis} />}</AnimatePresence>
      <AnimatePresence>
        {showSettings && (
          <ParentSettings settings={settings} onChange={updateSettings} onClose={() => setShowSettings(false)} />
        )}
      </AnimatePresence>
    </div>
  );
}
