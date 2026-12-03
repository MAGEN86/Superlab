import { motion } from 'framer-motion';
import { LogOut, RefreshCw } from 'lucide-react';
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { recheckAccess, signInWithEmail, signInWithGoogle, signOut, watchAccess, type AccessState, type LabUser } from '../services/auth';
import { loadAppConfig } from '../services/appConfig';
import { closeUserData, openUserData } from '../services/cloud';
import { hydrateStorage } from '../services/storage';
import { SecretLabBackdrop } from './ui/SecretLab';

// The lab itself loads after the door (keeps the first download small).
const App = lazy(() => import('../App'));

/** Dark "secret lab" door around the sign-in / waiting screens. */
function LabDoor({ children }: { children: ReactNode }) {
  return (
    <div className="relative isolate flex min-h-screen items-center justify-center p-4">
      <SecretLabBackdrop />
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 260, damping: 22 }}
        className="relative flex w-full max-w-md flex-col items-center gap-5 rounded-3xl border-[3px] border-cyan-300/70 bg-[#0b1026]/85 p-6 sm:p-8 text-center text-white shadow-[0_0_40px_rgb(34_211_238_/_0.35)]"
      >
        <span className="absolute -top-3 -start-4 rotate-12 rounded-md border-2 border-red-500 bg-red-500/15 px-2 text-sm font-black text-red-400">
          סודי ביותר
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
  const [busy, setBusy] = useState(false);
  return (
    <LabDoor>
      <span className="text-7xl" aria-hidden>
        🔐
      </span>
      <h1 className="font-display text-4xl font-black drop-shadow-[0_0_10px_rgb(168_85_247_/_0.7)]">מעבדת גיבורי-העל</h1>
      <p className="text-lg text-cyan-100/90">כניסה למדענים צעירים בלבד. מתחברים עם חשבון Google, ואחרי אישור – נכנסים למעבדה!</p>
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
        {busy ? 'פותחים את Google...' : 'התחברות עם Google'}
      </button>
      <ReviewerSignIn />
      <a href="/privacy.html" className="inline-flex min-h-12 items-center gap-1 text-sm text-cyan-100/80 underline underline-offset-4">
        <span aria-hidden>🔒</span> מדיניות פרטיות
      </a>
    </LabDoor>
  );
}

/** Small, folded: email + password for the app-store reviewers' test account (approved by the owner). */
export function ReviewerSignIn() {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="min-h-12 text-sm text-cyan-100/70 underline underline-offset-4">
        <span aria-hidden>🧪</span> כניסה לבודקים (Reviewer sign-in)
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
      <label className="sr-only" htmlFor="review-email">מייל</label>
      <input id="review-email" type="email" dir="ltr" autoComplete="username" required placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} className={field} />
      <label className="sr-only" htmlFor="review-password">סיסמה</label>
      <input id="review-password" type="password" dir="ltr" autoComplete="current-password" required placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} className={field} />
      {error && (
        <p role="alert" className="text-sm font-bold text-red-300">
          😕 {error}
        </p>
      )}
      <button type="submit" disabled={busy} className="btn-3d w-full bg-cyan-300 text-lab-ink">
        {busy ? 'נכנסים...' : '🔑 כניסה (Sign in)'}
      </button>
    </form>
  );
}

function PendingScreen({ user, onChecked }: { user: LabUser; onChecked: (state: AccessState) => void }) {
  const [checking, setChecking] = useState(false);
  return (
    <LabDoor>
      <motion.span className="text-7xl" animate={{ rotate: [0, -10, 10, 0] }} transition={{ duration: 2, repeat: Infinity }} aria-hidden>
        🔒
      </motion.span>
      <h1 className="font-display text-3xl font-black">שלום {user.name}!</h1>
      <p className="text-lg text-cyan-100/90">
        הכניסה למעבדה סגורה כרגע בשבילכם. אם זו טעות – פנו למנהל המעבדה, ואחרי שיפתח לכם אפשר לבדוק שוב. 🦉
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
          לבדוק שוב
        </button>
        <button type="button" onClick={() => void signOut()} className="btn-3d w-full bg-white/10 text-white">
          <LogOut className="size-6" aria-hidden />
          התנתקות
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

  // Approved → load this user's heroes from the cloud before showing the lab.
  const approvedId = access.status === 'approved' ? access.user.id : null;
  useEffect(() => {
    if (!approvedId) {
      closeUserData();
      return;
    }
    let alive = true;
    void Promise.allSettled([openUserData(approvedId), loadAppConfig()]).finally(() => alive && setReadyUser(approvedId));
    return () => {
      alive = false;
    };
  }, [approvedId]);

  if (access.status === 'off' && !localReady) return <Loading text="פותחים את המעבדה..." />;
  if (access.status === 'off') return <Suspense fallback={<Loading text="פותחים את המעבדה..." />}><App /></Suspense>;
  if (access.status === 'loading') return <Loading text="פותחים את דלת המעבדה..." />;
  if (access.status === 'signed-out') return <SignInScreen />;
  if (access.status === 'pending') return <PendingScreen user={access.user} onChecked={setAccess} />;
  if (readyUser !== access.user.id) return <Loading text="מביאים את הגיבורים שלכם..." />;
  return (
    <Suspense fallback={<Loading text="פותחים את המעבדה..." />}>
      <App key={access.user.id} account={{ user: access.user, onSignOut: () => void signOut() }} />
    </Suspense>
  );
}
