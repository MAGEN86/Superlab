import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, FlaskConical, Images, Megaphone, ShieldCheck, Volume2, VolumeX } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Creator } from './components/Creator/Creator';
import { Gallery } from './components/Gallery/Gallery';
import { HeroCard } from './components/HeroCard/HeroCard';
import { HeroIntro } from './components/HeroCard/HeroIntro';
import { Home } from './components/Home';
import { FloatingDecor } from './components/ui/FloatingDecor';
import { AccountChip } from './components/ui/AccountChip';
import { Button3D } from './components/ui/Button3D';
import { CreditBalance, NoCreditsNotice } from './components/ui/CreditCost';
import { CreditGiftNotice } from './components/ui/CreditGift';
import { LabLoader } from './components/ui/LabLoader';
import { ProfileDialog } from './components/ui/ProfileDialog';
import { CertificateDialog } from './components/ui/CertificateDialog';
import { SecretLabBackdrop } from './components/ui/SecretLab';
import { useAppConfig } from './hooks/useAppConfig';
import { useHeroes } from './hooks/useHeroes';
import { useProfile } from './hooks/useProfile';
import { generateHero, isMockMode } from './services/aiService';
import { creditsMissing, isAdmin, refreshCredits, watchCredits } from './services/appConfig';
import { isOutOfCredits, pictureFailMessage, PictureFailedError } from './services/providers/types';
import { notifyHeroCreated } from './services/notices';
import { trackStep } from './services/telemetry';
import type { LabUser } from './services/auth';
import { loadSettings, saveSettings, type AppSettings } from './services/storage';
import { useT } from './hooks/useLang';
import { useParentGate } from './hooks/useParentGate';
import { LanguageButton } from './components/ui/LanguageButton';
import type { Hero, HeroDraft, Story } from './types/hero';
import { t as textNow } from './i18n';
import { loadScreen } from './services/appUpdate';
import { handleGuardPop, holdScreen } from './services/screenHold';
import { clearPendingHero, markRunning, markStopped, pendingBook, pendingHero, savePendingHero, takeAutoResume } from './services/pendingWork';
import { newId } from './services/random';
import { getHero } from './services/storage';
import type { PendingHero } from './types/pending';

/** About how long a new hero takes (texts + the Nano Banana 3 picture) – paces the loader's filling tube. */
const HERO_EXPECTED_MS = 16_000;

// Heavier screens load on demand (keeps the first load small).
const ActivityStudio = lazy(loadScreen(() => import('./components/Activities/ActivityStudio').then((m) => ({ default: m.ActivityStudio }))));
const AdventureHub = lazy(loadScreen(() => import('./components/AdventureHub').then((m) => ({ default: m.AdventureHub }))));
const StoriesShelf = lazy(loadScreen(() => import('./components/StoriesShelf').then((m) => ({ default: m.StoriesShelf }))));
const AdminPage = lazy(loadScreen(() => import('./components/Admin/AdminPage').then((m) => ({ default: m.AdminPage }))));

const ScreenLoading = () => (
  <p className="py-20 text-center text-5xl" aria-label={textNow('common.loading')}>
    <span className="inline-block animate-bounce" aria-hidden>
      🧪
    </span>
  </p>
);

type View =
  | { name: 'home' }
  | { name: 'create'; draft?: HeroDraft; heroId?: string }
  | { name: 'card'; hero: Hero }
  | { name: 'gallery' }
  /** `pick` = "who is the story's hero?" before a new story. */
  | { name: 'stories'; pick?: boolean }
  /** `story` = open that book right away; `direct` = the new-story form right away (both from "📚 my stories"). */
  | { name: 'adventure'; hero: Hero; story?: Story; direct?: boolean }
  | { name: 'activity'; hero: Hero; kind: 'color' | 'puzzle' | 'maze' }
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
  const { profile, save: saveProfile } = useProfile();
  const [profileOpen, setProfileOpen] = useState(false);
  const [certificateOpen, setCertificateOpen] = useState(false);
  const [view, setView] = useState<View>({ name: 'home' });
  // Screens go into the browser history, so the phone's back button (and the "back" arrows) return to the
  // previous screen instead of leaving the lab. The views themselves stay in memory (they hold heroes).
  const viewRef = useRef(view);
  useEffect(() => {
    viewRef.current = view;
  }, [view]);
  const backStack = useRef<View[]>([]);
  const [previous, setPrevious] = useState<View | null>(null);
  const go = useCallback((next: View) => {
    backStack.current.push(viewRef.current);
    setPrevious(viewRef.current);
    window.history.pushState({ lab: backStack.current.length }, '');
    setView(next);
  }, []);
  const goBack = useCallback(() => window.history.back(), []);
  useEffect(() => {
    const onPop = () => {
      // A hero / book is being made: "back" stays on the loading screen (services/screenHold.ts).
      if (handleGuardPop()) return;
      const prev = backStack.current.pop();
      setPrevious(backStack.current.at(-1) ?? null);
      if (prev) setView(prev);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  const [loadingEmojis, setLoadingEmojis] = useState<[string, string] | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Credits missing for the last action (shown with an "ask for more" button). */
  const [missingCredits, setMissingCredits] = useState<number | null>(null);
  const [settings, setSettings] = useState<AppSettings>(loadSettings);
  const mock = isMockMode();
  const { announcement, features } = useAppConfig();
  const showAdmin = Boolean(account) && isAdmin();
  const t = useT();
  const { ask: askParent, gate: parentGate } = useParentGate();
  // Drop-off stats (admin page): the app was opened.
  useEffect(() => trackStep('open'), []);

  // The header's real height (it changes with screen size) → --header-h, used by sticky parts below it.
  const headerRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const update = () => document.documentElement.style.setProperty('--header-h', `${el.getBoundingClientRect().height}px`);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Owner gifts ("🎉 קיבלתם N קרדיטים!") show up soon: the balance is re-checked when the app is back on screen.
  useEffect(() => watchCredits(), []);

  // Every new screen starts at the top (e.g. the coloring page opened from the bottom of the card).
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [view.name]);

  const updateSettings = (changes: Partial<AppSettings>) => {
    saveSettings(changes);
    setSettings((old) => ({ ...old, ...changes }));
  };

  /** The new hero's intro movie is playing (the card comes after it). */
  const [intro, setIntro] = useState<Hero | null>(null);
  const showCard = (hero: Hero) => {
    if (viewRef.current.name === 'card') setView({ name: 'card', hero });
    else go({ name: 'card', hero });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  /**
   * options.id = replace that hero; no id = a new hero (also for "keep the old one" copies).
   * `resume` = a hero whose app was closed while it was drawn: the same id and picture key (the server returns the
   * picture it already drew, free).
   */
  const runGeneration = async (draft: HeroDraft, options?: { id?: string; variant: number }, resume?: PendingHero) => {
    setError(null);
    setMissingCredits(null);
    const missing = creditsMissing(1);
    if (missing > 0) {
      if (resume) clearPendingHero(resume.jobId);
      setMissingCredits(missing);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const job: PendingHero = resume ?? {
      jobId: newId(),
      draft,
      heroId: options?.id ?? newId(),
      variant: options?.variant ?? 0,
      redraw: options !== undefined,
      startedAt: new Date().toISOString(),
    };
    savePendingHero(job);
    markRunning(job.jobId);
    // The phone's back button can't leave the hero half made (in the Play app it would close the app).
    const release = holdScreen();
    setLoadingEmojis([job.draft.animals[0].emoji, job.draft.animals[1].emoji]);
    try {
      const hero = await generateHero(job.draft, { id: job.heroId, variant: job.variant, pictureKey: job.jobId });
      // Heroes are saved automatically – no "save" button needed.
      if (!save(hero)) setError(t('error.galleryFull'));
      else if (!hero.isMock) notifyHeroCreated(hero, job.redraw);
      trackStep('hero-made');
      // 🎬 A short intro movie of the new hero first (not with reduced motion) – then the card.
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) showCard(hero);
      else setIntro(hero);
    } catch (err) {
      if (isOutOfCredits(err)) setMissingCredits(1);
      // The AI picture failed: an error, never a demo drawing (its credits were given back by the server).
      else setError(err instanceof PictureFailedError ? pictureFailMessage(err) : t('error.general'));
    } finally {
      // Done or shown as an error: only a hero cut off by closing the app is finished later.
      clearPendingHero(job.jobId);
      markStopped(job.jobId);
      release();
      setLoadingEmojis(null);
      void refreshCredits();
    }
  };

  // The app was closed while a book / hero was being made: go on with it once when the lab opens.
  useEffect(() => {
    const timer = setTimeout(() => {
      const book = pendingBook();
      const bookHero = book ? getHero(book.heroId) : undefined;
      if (book && bookHero) {
        if (viewRef.current.name !== 'adventure') go({ name: 'adventure', hero: bookHero }); // StoryStudio goes on with the book there
        return;
      }
      const hero = pendingHero();
      if (hero && takeAutoResume(hero.jobId)) void runGeneration(hero.draft, undefined, hero);
    }, 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the lab opens
  }, []);

  /** `short` = what phones show next to the icon ('' = icon only); the full label is the accessible name. */
  const navButton = (target: 'create' | 'gallery', label: string, icon: ReactNode, short = '') => {
    const active = view.name === target;
    return (
      <button
        type="button"
        onClick={() => {
          setError(null);
          setMissingCredits(null);
          go(target === 'create' ? { name: 'create' } : { name: 'gallery' });
        }}
        aria-current={active ? 'page' : undefined}
        aria-label={label}
        className={`flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-2xl border-[3px] border-lab-ink px-2 text-base font-bold shadow-pop-sm transition-transform active:translate-y-0.5 sm:min-h-[52px] sm:min-w-[52px] sm:px-4 sm:text-lg ${
          active ? 'bg-lab-yellow text-lab-ink' : 'bg-white text-lab-ink'
        }`}
      >
        {icon}
        <span className="hidden lg:inline">{label}</span>
        {short && <span className="lg:hidden">{short}</span>}
      </button>
    );
  };

  return (
    <div className="relative isolate min-h-screen pb-12">
      <FloatingDecor />
      <CreditGiftNotice />
      <AnimatePresence>
        {profileOpen && (
          <ProfileDialog profile={profile} photoUrl={account?.user.avatarUrl} onSave={saveProfile} onClose={() => setProfileOpen(false)} />
        )}
        {certificateOpen && (
          <CertificateDialog
            profile={profile}
            heroes={heroes}
            onPickName={() => {
              setCertificateOpen(false);
              setProfileOpen(true);
            }}
            onClose={() => setCertificateOpen(false)}
          />
        )}
      </AnimatePresence>
      {(view.name === 'create' || view.name === 'home') && <SecretLabBackdrop />}
      <header ref={headerRef} className="sticky top-0 z-40 border-b-[3px] pt-[env(safe-area-inset-top)] border-lab-neon/60 bg-lab-night/95 text-white shadow-[0_4px_24px_rgb(34_211_238_/_0.25)] backdrop-blur">
        {/* One row: navigation on the start side, the lab's name in the middle, the user's things on the end side. */}
        <div className="mx-auto grid max-w-7xl grid-cols-[1fr_auto_1fr] items-center gap-1 px-2 py-2 sm:gap-3 sm:px-4">
          <nav className="flex items-center gap-1 justify-self-start sm:gap-2" aria-label={t('nav.main')}>
            {navButton('create', t('nav.lab'), <span aria-hidden>🧪</span>)}
            {navButton('gallery', t('nav.gallery', { count: heroes.length }), <Images className="size-5" aria-hidden />, String(heroes.length))}
          </nav>

          <button type="button" onClick={() => view.name !== 'home' && go({ name: 'home' })} className="flex min-h-11 min-w-11 items-center justify-center gap-2" aria-label={t('app.homeLabel')}>
            <motion.span
              aria-hidden
              animate={{ rotate: [0, -12, 12, -6, 0] }}
              transition={{ duration: 1.4, repeat: Infinity, repeatDelay: 4 }}
              className="inline-flex"
            >
              <FlaskConical className="size-8 text-lab-neon drop-shadow-[0_0_8px_rgb(34_211_238_/_0.8)] sm:size-9" />
            </motion.span>
            <span className="font-display hidden whitespace-nowrap text-2xl font-black text-white drop-shadow-[0_0_10px_rgb(168_85_247_/_0.7)] md:inline lg:text-3xl">
              {t('app.title')}
            </span>
          </button>

          <div className="flex items-center gap-1 justify-self-end sm:gap-2">
            {mock && (
              <span className="hidden rounded-full bg-lab-orange/25 px-3 py-1 text-sm font-bold text-orange-200 xl:inline" title={t('header.demoModeHint')}>
                {t('header.demoMode')}
              </span>
            )}
            <CreditBalance />
            <button
              type="button"
              onClick={() => updateSettings({ sounds: !settings.sounds })}
              aria-pressed={settings.sounds}
              aria-label={settings.sounds ? t('sound.mute') : t('sound.unmute')}
              title={settings.sounds ? t('sound.mute') : t('sound.unmute')}
              // Signed in on a phone: sound lives in the account menu (keeps the header one row on narrow phones).
              className={`${account ? 'hidden sm:flex' : 'flex'} size-11 items-center justify-center rounded-2xl border-[3px] border-lab-neon/50 bg-white/10 text-white hover:bg-white/20 sm:size-[52px]`}
            >
              {settings.sounds ? <Volume2 className="size-6" aria-hidden /> : <VolumeX className="size-6 text-white/60" aria-hidden />}
            </button>
            {showAdmin && (
              <button
                type="button"
                onClick={() => go({ name: 'admin' })}
                aria-current={view.name === 'admin' ? 'page' : undefined}
                aria-label={t('nav.admin')}
                title={t('nav.admin')}
                className={`hidden size-11 items-center justify-center rounded-2xl border-[3px] sm:flex sm:size-[52px] ${
                  view.name === 'admin' ? 'border-lab-ink bg-lab-yellow text-lab-ink' : 'border-lab-neon/50 bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                <ShieldCheck className="size-6" aria-hidden />
              </button>
            )}
            {account && (
              <AccountChip
                user={account.user}
                profile={profile}
                onProfile={() => setProfileOpen(true)}
                onCertificate={() => setCertificateOpen(true)}
                onSignOut={account.onSignOut}
                sounds={settings.sounds}
                onToggleSounds={() => updateSettings({ sounds: !settings.sounds })}
                onAdmin={showAdmin ? () => go({ name: 'admin' }) : undefined}
                canDelete={!showAdmin}
              />
            )}
          </div>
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
          {missingCredits !== null && (
            <div className="mx-auto mb-4 max-w-xl">
              <NoCreditsNotice missing={missingCredits} onClose={() => setMissingCredits(null)} />
            </div>
          )}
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

        {view.name === 'home' && (
          <Home
            heroes={heroes}
            onLab={() => go({ name: 'create' })}
            onGallery={() => go({ name: 'gallery' })}
            onStories={features.story ? () => go({ name: 'stories' }) : undefined}
          />
        )}

        {view.name === 'create' && (
          <Creator
            key={view.heroId ?? 'new'}
            initial={view.draft}
            onLaunch={(draft) => runGeneration(draft, view.heroId ? { id: view.heroId, variant: 0 } : undefined)}
          />
        )}

        {/* The card's back button always leads to the gallery (a real "back" when we came from there). */}
        {view.name === 'card' && (
          <Button3D variant="white" onClick={() => (previous?.name === 'gallery' ? goBack() : go({ name: 'gallery' }))} className="mb-3">
            <ArrowRight className="size-6 ltr:-scale-x-100" aria-hidden />
            {t('nav.backToGallery')}
          </Button3D>
        )}

        {view.name === 'card' && (
          <HeroCard
            hero={view.hero}
            onActivity={(activity) =>
              go(activity === 'story' ? { name: 'adventure', hero: view.hero } : { name: 'activity', hero: view.hero, kind: activity })
            }
            onRegenerate={(mode) =>
              runGeneration(toDraft(view.hero), { id: mode === 'replace' ? view.hero.id : undefined, variant: view.hero.variant + 1 })
            }
            onEdit={(mode) => go({ name: 'create', draft: toDraft(view.hero), heroId: mode === 'replace' ? view.hero.id : undefined })}
            // Local development only: watch the new-hero intro again without making (and paying for) a hero.
            onPreviewIntro={import.meta.env.DEV ? () => setIntro(view.hero) : undefined}
          />
        )}

        {view.name === 'gallery' && (
          <Gallery
            heroes={heroes}
            onOpen={(hero) => go({ name: 'card', hero })}
            onAdventure={(hero) => go({ name: 'adventure', hero })}
            onDelete={(hero) => remove(hero.id)}
            onCreate={() => go({ name: 'create' })}
          />
        )}

        <Suspense fallback={<ScreenLoading />}>
          {view.name === 'activity' && (
            <ActivityStudio hero={view.hero} kind={view.kind} onBack={goBack} />
          )}

          {view.name === 'admin' && showAdmin && <AdminPage />}

          {view.name === 'stories' && (
            <StoriesShelf
              key={view.pick ? 'pick' : 'shelf'}
              heroes={heroes}
              onRead={(story, hero) => go({ name: 'adventure', hero, story })}
              onNewStory={(hero) => go({ name: 'adventure', hero, direct: true })}
              onCreateHero={() => go({ name: 'create' })}
              picking={view.pick}
              onPick={() => go({ name: 'stories', pick: true })}
              onBack={goBack}
            />
          )}

          {view.name === 'adventure' && (
            <AdventureHub
              key={`${view.hero.id}|${view.story?.id ?? ''}|${view.direct ? 'new' : ''}`}
              hero={view.hero}
              initialStory={view.story}
              direct={view.direct}
              onBack={goBack}
              onOpenHero={(hero) => go({ name: 'adventure', hero })}
            />
          )}
        </Suspense>
      </main>

      {/* Signed in: language, privacy policy + account deletion live in the account menu (tap the picture). */}
      {!account && (
        <footer className="flex flex-wrap items-center justify-center gap-x-6 py-6 text-center">
          <LanguageButton look="link" />
          <a
            href={t('account.privacyHref')}
            onClick={(e) => {
              e.preventDefault();
              askParent(() => window.location.assign(t('account.privacyHref')));
            }}
            className="inline-flex min-h-12 items-center gap-1 text-sm font-semibold text-lab-ink/60 underline-offset-4 hover:underline">
            <span aria-hidden>🔒</span> {t('account.privacy')}
          </a>
        </footer>
      )}

      {parentGate}
      <AnimatePresence>
        {intro && (
          <HeroIntro
            key={intro.id}
            hero={intro}
            onDone={() => {
              setIntro(null);
              showCard(intro);
            }}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>{loadingEmojis && <LabLoader emojis={loadingEmojis} expectedMs={HERO_EXPECTED_MS} />}</AnimatePresence>
    </div>
  );
}
