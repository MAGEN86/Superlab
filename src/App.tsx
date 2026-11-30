import { AnimatePresence, motion } from 'framer-motion';
import { FlaskConical, Images, LogOut, Megaphone, ShieldCheck, Volume2, VolumeX } from 'lucide-react';
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { Creator } from './components/Creator/Creator';
import { Gallery } from './components/Gallery/Gallery';
import { HeroCard } from './components/HeroCard/HeroCard';
import { FloatingDecor } from './components/ui/FloatingDecor';
import { CreditBalance } from './components/ui/CreditCost';
import { LabLoader } from './components/ui/LabLoader';
import { SecretLabBackdrop } from './components/ui/SecretLab';
import { useAppConfig } from './hooks/useAppConfig';
import { useHeroes } from './hooks/useHeroes';
import { generateHero, isMockMode } from './services/aiService';
import { creditsMissing, isAdmin, noCreditsMessage, refreshCredits } from './services/appConfig';
import { isOutOfCredits } from './services/providers/types';
import type { LabUser } from './services/auth';
import { loadSettings, saveSettings, type AppSettings } from './services/storage';
import type { Hero, HeroDraft } from './types/hero';

// Heavier screens load on demand (keeps the first load small).
const ActivityStudio = lazy(() => import('./components/Activities/ActivityStudio').then((m) => ({ default: m.ActivityStudio })));
const AdventureHub = lazy(() => import('./components/AdventureHub').then((m) => ({ default: m.AdventureHub })));
const AdminPage = lazy(() => import('./components/Admin/AdminPage').then((m) => ({ default: m.AdminPage })));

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
  | { name: 'activity'; hero: Hero }
  | { name: 'admin' };

function toDraft(hero: Hero): HeroDraft {
  const { animals, fusionLayout, artStyle, name, powers, outfit, colors, personality } = hero;
  return { animals, fusionLayout, artStyle, name, powers, outfit, colors, personality };
}

interface AppProps {
  /** Signed-in Google user (published site); absent when accounts are off (local development). */
  account?: { user: LabUser; onSignOut: () => void };
}

export default function App({ account }: AppProps = {}) {
  const { heroes, save, remove } = useHeroes();
  const [view, setView] = useState<View>({ name: 'create' });
  const [loadingEmojis, setLoadingEmojis] = useState<[string, string] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [settings, setSettings] = useState<AppSettings>(loadSettings);
  const mock = isMockMode();
  const { announcement } = useAppConfig();
  const showAdmin = Boolean(account) && isAdmin();

  // Every new screen starts at the top (e.g. the coloring page opened from the bottom of the card).
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [view.name]);

  const updateSettings = (next: AppSettings) => {
    saveSettings(next);
    setSettings(next);
  };

  /** options.id = replace that hero; no id = a new hero (also for "keep the old one" copies). */
  const runGeneration = async (draft: HeroDraft, options?: { id?: string; variant: number }) => {
    setError(null);
    const missing = creditsMissing(1);
    if (missing > 0) {
      setError(noCreditsMessage(missing));
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setLoadingEmojis([draft.animals[0].emoji, draft.animals[1].emoji]);
    try {
      const hero = await generateHero(draft, options);
      // Heroes are saved automatically – no "save" button needed.
      if (!save(hero)) setError('😬 אין מקום בגלריה. מחקו גיבור ישן ונסו שוב.');
      else if (!isMockMode() && hero.isMock) setError('✨ חלק מהקסם לא עבד הפעם, אז השתמשנו בציור הדגמה. אפשר לנסות "ציור חדש".');
      setView({ name: 'card', hero });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(isOutOfCredits(err) ? noCreditsMessage(1) : '😅 אופס! משהו השתבש במעבדה. נסו שוב.');
    } finally {
      setLoadingEmojis(null);
      void refreshCredits();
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
          active ? 'bg-lab-yellow text-lab-ink' : 'bg-white text-lab-ink'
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
      {view.name === 'create' && <SecretLabBackdrop />}
      <header className="sticky top-0 z-40 border-b-[3px] border-lab-neon/60 bg-lab-night/95 text-white shadow-[0_4px_24px_rgb(34_211_238_/_0.25)] backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <button type="button" onClick={() => setView({ name: 'create' })} className="flex items-center gap-2 text-start">
            <motion.span
              aria-hidden
              animate={{ rotate: [0, -12, 12, -6, 0] }}
              transition={{ duration: 1.4, repeat: Infinity, repeatDelay: 4 }}
              className="inline-flex"
            >
              <FlaskConical className="size-9 text-lab-neon drop-shadow-[0_0_8px_rgb(34_211_238_/_0.8)]" />
            </motion.span>
            <span className="font-display text-2xl font-black text-white drop-shadow-[0_0_10px_rgb(168_85_247_/_0.7)] sm:text-3xl">מעבדת גיבורי-העל</span>
          </button>
          <nav className="flex items-center gap-2" aria-label="ניווט ראשי">
            {mock && (
              <span className="hidden rounded-full bg-lab-orange/25 px-3 py-1 text-sm font-bold text-orange-200 md:inline" title="אין מפתחות API – הכל עובד בהדגמה">
                🎭 מצב הדגמה
              </span>
            )}
            <CreditBalance />
            {navButton('create', 'מעבדה', <span aria-hidden>🧪</span>)}
            <button
              type="button"
              onClick={() => updateSettings({ ...settings, sounds: !settings.sounds })}
              aria-pressed={settings.sounds}
              aria-label={settings.sounds ? 'להשתיק צלילים' : 'להפעיל צלילים'}
              title={settings.sounds ? 'להשתיק צלילים' : 'להפעיל צלילים'}
              className="flex size-[52px] items-center justify-center rounded-2xl border-[3px] border-lab-neon/50 bg-white/10 text-white hover:bg-white/20"
            >
              {settings.sounds ? <Volume2 className="size-6" aria-hidden /> : <VolumeX className="size-6 text-white/60" aria-hidden />}
            </button>
            {navButton(
              'gallery',
              `גלריה (${heroes.length})`,
              <Images className="size-5" aria-hidden />,
            )}
            {showAdmin && (
              <button
                type="button"
                onClick={() => setView({ name: 'admin' })}
                aria-current={view.name === 'admin' ? 'page' : undefined}
                aria-label="דף ניהול"
                title="דף ניהול"
                className={`flex size-[52px] items-center justify-center rounded-2xl border-[3px] ${
                  view.name === 'admin' ? 'border-lab-ink bg-lab-yellow text-lab-ink' : 'border-lab-neon/50 bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                <ShieldCheck className="size-6" aria-hidden />
              </button>
            )}
            {account && (
              <span className="flex items-center gap-1 rounded-2xl border-[3px] border-lab-neon/50 bg-white/10 p-1 ps-2">
                {account.user.avatarUrl ? (
                  <img src={account.user.avatarUrl} alt="" referrerPolicy="no-referrer" className="size-9 rounded-full border-2 border-white/70" />
                ) : (
                  <span className="text-2xl" aria-hidden>
                    🧑‍🔬
                  </span>
                )}
                <span className="hidden max-w-[9rem] truncate text-sm font-bold lg:inline">{account.user.name}</span>
                <button
                  type="button"
                  onClick={account.onSignOut}
                  aria-label="התנתקות"
                  title="התנתקות"
                  className="flex size-10 items-center justify-center rounded-xl text-white hover:bg-white/20"
                >
                  <LogOut className="size-5" aria-hidden />
                </button>
              </span>
            )}
          </nav>
        </div>
      </header>

      {announcement && (
        <div className="border-b-[3px] border-lab-ink/10 bg-lab-yellow/90 px-4 py-2 text-center text-base font-bold text-lab-ink sm:text-lg" role="status">
          <Megaphone className="me-2 inline size-5 align-[-3px]" aria-hidden />
          {announcement}
        </div>
      )}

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
            onRegenerate={(mode) =>
              runGeneration(toDraft(view.hero), { id: mode === 'replace' ? view.hero.id : undefined, variant: view.hero.variant + 1 })
            }
            onEdit={(mode) => setView({ name: 'create', draft: toDraft(view.hero), heroId: mode === 'replace' ? view.hero.id : undefined })}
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

          {view.name === 'admin' && showAdmin && <AdminPage />}

          {view.name === 'adventure' && (
            <AdventureHub hero={view.hero} onBack={() => setView({ name: 'card', hero: view.hero })} />
          )}
        </Suspense>
      </main>

      <footer className="py-6 text-center">
        <a href="/privacy.html" className="inline-flex min-h-12 items-center gap-1 text-sm font-semibold text-lab-ink/60 underline-offset-4 hover:underline">
          <span aria-hidden>🔒</span> מדיניות פרטיות
        </a>
      </footer>

      <AnimatePresence>{loadingEmojis && <LabLoader emojis={loadingEmojis} />}</AnimatePresence>
    </div>
  );
}
