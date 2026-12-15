import { restorePurchases } from '../services/billing';
import { motion } from 'framer-motion';
import { LogOut, RefreshCw } from 'lucide-react';
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { recheckAccess, signInWithEmail, signInWithGoogle, signOut, watchAccess, type AccessState, type LabUser } from '../services/auth';
import { applyCachedConfig, loadAppConfig } from '../services/appConfig';
import { closeUserData, openUserData, watchCloud } from '../services/cloud';
import { hydrateStorage } from '../services/storage';
import { SecretLabBackdrop } from './ui/SecretLab';
import { useT } from '../hooks/useLang';
import { LanguageButton } from './ui/LanguageButton';
import { loadScreen } from '../services/appUpdate';

// The lab itself loads after the door (keeps the first download small).
const App = lazy(loadScreen(() => import('../App')));

/** Dark "secret lab" door around the sign-in / waiting screens. */
function LabDoor({ children }: { children: ReactNode }) {
  const t = useT();
  return (
    <div className="relative isolate flex min-h-screen items-center justify-center p-4">
      <SecretLabBackdrop />
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 260, damping: 22 }}
        className="relative flex w-full max-w-md flex-col items-center gap-5 rounded-3xl border-[3px] border-cyan-300/70 bg-[#0b1026]/85 p-6 sm:p-8 text-center text-white shadow-[0_0_40px_rgb(34_211_238_/_0.35)]"
      >
        <span className="absolute -top-3 -start-4 rotate-12 rounded-md ltr:-rotate-12 border-2 border-red-500 bg-red-500/15 px-2 text-sm font-black text-red-400">
          {t('lab.topSecret')}
        </span>
        {children}
      </motion.div>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" className="size-7" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

function SignInScreen() {
  const t = useT();
  const [busy, setBusy] = useState(false);
  return (
    <LabDoor>
      {/* At the top, never at the bottom of the page (the owner's decision): the privacy policy + the language. */}
      <div className="flex w-full items-center justify-between gap-2">
        <a href={t('account.privacyHref')} className="inline-flex min-h-12 items-center gap-1 text-sm text-cyan-100/80 underline underline-offset-4">
          <span aria-hidden>🔒</span> {t('account.privacy')}
        </a>
        <LanguageButton className="flex" />
      </div>
      <span className="text-7xl" aria-hidden>
        🔐
      </span>
      <h1 className="font-display text-4xl font-black drop-shadow-[0_0_10px_rgb(168_85_247_/_0.7)]">{t('app.title')}</h1>
      <p className="text-lg text-cyan-100/90">{t('signin.intro')}</p>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          void signInWithGoogle().finally(() => setBusy(false));
        }}
        className="btn-3d w-full bg-white text-lab-ink"
      >
        <GoogleIcon />
        {busy ? t('signin.opening') : t('signin.google')}
      </button>
      <ReviewerSignIn />
    </LabDoor>
  );
}

/** Small, folded: email + password for the app-store reviewers' test account (approved by the owner). */
export function ReviewerSignIn() {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="min-h-12 text-sm text-cyan-100/70 underline underline-offset-4">
        {t('signin.reviewers')}
      </button>
    );
  }
  const field = 'min-h-12 w-full rounded-2xl border-2 border-cyan-300/60 bg-white/10 px-4 text-start text-lg text-white placeholder:text-cyan-100/50';
  return (
    <form
      className="flex w-full flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        void signInWithEmail(email, password).then((err) => {
          setError(err);
          setBusy(false);
        });
      }}
    >
      <label className="sr-only" htmlFor="review-email">{t('signin.email')}</label>
      <input id="review-email" type="email" dir="ltr" autoComplete="username" required placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} className={field} />
      <label className="sr-only" htmlFor="review-password">{t('signin.password')}</label>
      <input id="review-password" type="password" dir="ltr" autoComplete="current-password" required placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} className={field} />
      {error && (
        <p role="alert" className="text-sm font-bold text-red-300">
          😕 {error}
        </p>
      )}
      <button type="submit" disabled={busy} className="btn-3d w-full bg-cyan-300 text-lab-ink">
        {busy ? t('signin.busy') : t('signin.submit')}
      </button>
    </form>
  );
}

function PendingScreen({ user, onChecked }: { user: LabUser; onChecked: (state: AccessState) => void }) {
  const t = useT();
  const [checking, setChecking] = useState(false);
  return (
    <LabDoor>
      <motion.span className="text-7xl" animate={{ rotate: [0, -10, 10, 0] }} transition={{ duration: 2, repeat: Infinity }} aria-hidden>
        🔒
      </motion.span>
      <h1 className="font-display text-3xl font-black">{t('signin.hello', { name: user.name })}</h1>
      <p className="text-lg text-cyan-100/90">
        {t('signin.closed')}
      </p>
      <div className="flex w-full flex-col gap-2">
        <button
          type="button"
          disabled={checking}
          onClick={() => {
            setChecking(true);
            void recheckAccess()
              .then(onChecked)
              .finally(() => setChecking(false));
          }}
          className="btn-3d w-full bg-lab-yellow text-lab-ink"
        >
          <RefreshCw className={`size-6 ${checking ? 'animate-spin' : ''}`} aria-hidden />
          {t('signin.checkAgain')}
        </button>
        <button type="button" onClick={() => void signOut()} className="btn-3d w-full bg-white/10 text-white">
          <LogOut className="size-6" aria-hidden />
          {t('account.signOut')}
        </button>
      </div>
    </LabDoor>
  );
}

function Loading({ text }: { text: string }) {
  return (
    <LabDoor>
      <motion.span className="text-7xl" animate={{ scale: [1, 1.15, 1] }} transition={{ duration: 1.2, repeat: Infinity }} aria-hidden>
        🧪
      </motion.span>
      <p className="text-xl font-bold" role="status">
        {text}
      </p>
    </LabDoor>
  );
}

/**
 * Published site: only signed-in AND approved Google users get into the app, each with their own heroes.
 * When accounts are not configured (local development) the app opens directly.
 */
export function AuthGate() {
  const t = useT();
  const [access, setAccess] = useState<AccessState>({ status: 'loading' });
  const [readyUser, setReadyUser] = useState<string | null>(null);
  const [localReady, setLocalReady] = useState(false);

  useEffect(() => watchAccess(setAccess), []);

  // No accounts (local development): just load this device's heroes.
  const isLocal = access.status === 'off';
  useEffect(() => {
    if (!isLocal) return;
    let alive = true;
    void Promise.all([hydrateStorage(), loadAppConfig()]).finally(() => alive && setLocalReady(true));
    return () => {
      alive = false;
    };
  }, [isLocal]);

  // Approved → open the lab with this device's copy of the user's heroes and the last config; the cloud copy and the
  // current config come in the background. Only on a device that has neither yet does the lab wait for them.
  const approvedId = access.status === 'approved' ? access.user.id : null;
  useEffect(() => {
    if (!approvedId) {
      closeUserData();
      return;
    }
    let alive = true;
    // A phone app comes back from the background without starting again: look for news in the cloud then too.
    const stopWatching = watchCloud(approvedId);
    const hadConfig = applyCachedConfig();
    const config = loadAppConfig();
    void (async () => {
      const { local, cloud } = await openUserData(approvedId);
      await Promise.allSettled([local ? null : cloud, hadConfig ? null : config]);
      if (alive) setReadyUser(approvedId);
      await Promise.allSettled([cloud, config]);
      // 🛒 Credits paid for but never received (the app closed mid-purchase…) are added now.
      void restorePurchases();
    })();
    return () => {
      alive = false;
      stopWatching();
    };
  }, [approvedId]);

  if (access.status === 'off' && !localReady) return <Loading text={t('loading.lab')} />;
  if (access.status === 'off') return <Suspense fallback={<Loading text={t('loading.lab')} />}><App /></Suspense>;
  if (access.status === 'loading') return <Loading text={t('loading.door')} />;
  if (access.status === 'signed-out') return <SignInScreen />;
  if (access.status === 'pending') return <PendingScreen user={access.user} onChecked={setAccess} />;
  if (readyUser !== access.user.id) return <Loading text={t('loading.heroes')} />;
  return (
    <Suspense fallback={<Loading text={t('loading.lab')} />}>
      <App key={access.user.id} account={{ user: access.user, onSignOut: () => void signOut() }} />
    </Suspense>
  );
}
