import { AnimatePresence, motion } from 'framer-motion';
import { FlaskConical, Images, Settings, Volume2, VolumeX } from 'lucide-react';
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { Creator } from './components/Creator/Creator';
import { Gallery } from './components/Gallery/Gallery';
import { HeroCard } from './components/HeroCard/HeroCard';
import { ParentSettings } from './components/ParentSettings';
import { FloatingDecor } from './components/ui/FloatingDecor';
import { LabLoader } from './components/ui/LabLoader';
import { useHeroes } from './hooks/useHeroes';
import { generateHero, isMockMode } from './services/aiService';
import { loadSettings, saveSettings, type AppSettings } from './services/storage';
import type { Hero, HeroDraft } from './types/hero';

// Heavier screens load on demand (keeps the first load small).
const ActivityStudio = lazy(() => import('./components/Activities/ActivityStudio').then((m) => ({ default: m.ActivityStudio })));
const AdventureHub = lazy(() => import('./components/AdventureHub').then((m) => ({ default: m.AdventureHub })));

const ScreenLoading = () => (
  <p className="py-20 text-center text-5xl" aria-label="טוען">
    <span className="inline-block animate-bounce" aria-hidden>
      🧪
    </span>
  </p>
);

type View =
  | { name: 'create'; draft?: HeroDraft; heroId?: string }
  | { name: 'card'; hero: Hero }
  | { name: 'gallery' }
  | { name: 'adventure'; hero: Hero }
  | { name: 'activity'; hero: Hero };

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

  // Every new screen starts at the top (e.g. the coloring page opened from the bottom of the card).
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [view.name]);

  const updateSettings = (next: AppSettings) => {
    saveSettings(next);
    setSettings(next);
  };

  const runGeneration = async (draft: HeroDraft, options?: { id: string; variant: number }) => {
    setError(null);
    setLoadingEmojis([draft.animals[0].emoji, draft.animals[1].emoji]);
    try {
      const hero = await generateHero(draft, options);
      // Heroes are saved automatically – no "save" button needed.
      if (!save(hero)) setError('😬 אין מקום בגלריה. מחקו גיבור ישן ונסו שוב.');
      else if (!isMockMode() && hero.isMock) setError('✨ חלק מהקסם לא עבד הפעם, אז השתמשנו בציור הדגמה. אפשר לנסות "ציור חדש".');
      setView({ name: 'card', hero });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setError('😅 אופס! משהו השתבש במעבדה. נסו שוב.');
    } finally {
      setLoadingEmojis(null);
    }
  };

  const navButton = (target: 'create' | 'gallery', label: string, icon: ReactNode) => {
    const active = view.name === target;
    return (
      <button
        type="button"
        onClick={() => {
          setError(null);
          setView(target === 'create' ? { name: 'create' } : { name: 'gallery' });
        }}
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
    <div className="relative isolate min-h-screen pb-12">
      <FloatingDecor />
      <header className="sticky top-0 z-40 border-b-[3px] border-lab-ink bg-white/85 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <button type="button" onClick={() => setView({ name: 'create' })} className="flex items-center gap-2 text-start">
            <motion.span
              aria-hidden
              animate={{ rotate: [0, -12, 12, -6, 0] }}
              transition={{ duration: 1.4, repeat: Infinity, repeatDelay: 4 }}
              className="inline-flex"
            >
              <FlaskConical className="size-9 text-lab-purple" />
            </motion.span>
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
              onClick={() => updateSettings({ ...settings, sounds: !settings.sounds })}
              aria-pressed={settings.sounds}
              aria-label={settings.sounds ? 'להשתיק צלילים' : 'להפעיל צלילים'}
              title={settings.sounds ? 'להשתיק צלילים' : 'להפעיל צלילים'}
              className="flex size-[52px] items-center justify-center rounded-2xl border-[3px] border-lab-ink/40 bg-white"
            >
              {settings.sounds ? <Volume2 className="size-6" aria-hidden /> : <VolumeX className="size-6 text-lab-ink/50" aria-hidden />}
            </button>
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

      {/* The story book gets (almost) the whole width of big screens. */}
      <main className={`mx-auto px-4 pt-6 ${view.name === 'adventure' ? 'max-w-[1900px]' : 'max-w-7xl'}`}>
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
          <Creator
            key={view.heroId ?? 'new'}
            initial={view.draft}
            onLaunch={(draft) => runGeneration(draft, view.heroId ? { id: view.heroId, variant: 0 } : undefined)}
          />
        )}

        {view.name === 'card' && (
          <HeroCard
            hero={view.hero}
            onActivity={(activity) =>
              setView(activity === 'story' ? { name: 'adventure', hero: view.hero } : { name: 'activity', hero: view.hero })
            }
            onRegenerate={() => runGeneration(toDraft(view.hero), { id: view.hero.id, variant: view.hero.variant + 1 })}
            onEdit={() => setView({ name: 'create', draft: toDraft(view.hero), heroId: view.hero.id })}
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

        <Suspense fallback={<ScreenLoading />}>
          {view.name === 'activity' && (
            <ActivityStudio hero={view.hero} onBack={() => setView({ name: 'card', hero: view.hero })} />
          )}

          {view.name === 'adventure' && (
            <AdventureHub hero={view.hero} onBack={() => setView({ name: 'card', hero: view.hero })} />
          )}
        </Suspense>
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
