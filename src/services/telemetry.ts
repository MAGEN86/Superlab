import { accountsEnabled, currentAccessToken, LAB_API } from './auth';

/**
 * 🐞 Error monitoring + wizard drop-off, through our own server (no third-party tracker – this is a kids' app):
 * - reportError: an error the app caught → the activity log + a Telegram alert to the owner (`client-error`)
 * - trackStep: a step the child reached (open → wizard steps → hero → story) → the admin page's drop-off chart (`funnel`)
 * Only on the published site, for a signed-in user. Fire-and-forget: never slows the child down, never throws.
 */

export type FunnelStep =
  | 'open'
  | 'creator-1'
  | 'creator-2'
  | 'creator-3'
  | 'creator-4'
  | 'creator-5'
  | 'creator-6'
  | 'hero-made'
  | 'story-open'
  | 'story-made';

function post(action: string, body: object): void {
  const token = currentAccessToken();
  if (!accountsEnabled() || !token) return;
  try {
    void fetch(`${LAB_API}?action=${action}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // never break the app over a report
  }
}

/** Steps already sent in this visit (the server also keeps each user + step once per 30 minutes). */
const sentSteps = new Set<FunnelStep>();

export function trackStep(step: FunnelStep): void {
  if (sentSteps.has(step)) return;
  sentSteps.add(step);
  post('funnel', { step });
}

/** Browser noise that is not our bug: extensions, cross-origin "Script error.", ResizeObserver warnings, offline. */
export function isNoise(message: string, source = ''): boolean {
  return (
    !message ||
    /^Script error\.?$/i.test(message) ||
    /ResizeObserver loop/i.test(message) ||
    /(chrome|moz|safari)-extension:\/\//i.test(`${message} ${source}`) ||
    /^(Failed to fetch|NetworkError when attempting to fetch resource\.|Load failed)$/i.test(message)
  );
}

/** At most 5 reports per visit, and the same message only once. */
const sentErrors = new Set<string>();

export function reportError(error: unknown, where = ''): void {
  const err = error instanceof Error ? error : new Error(typeof error === 'string' ? error : JSON.stringify(error ?? 'unknown'));
  const message = `${err.name && err.name !== 'Error' ? `${err.name}: ` : ''}${err.message}`.slice(0, 300);
  if (isNoise(err.message, err.stack) || sentErrors.has(message) || sentErrors.size >= 5) return;
  sentErrors.add(message);
  post('client-error', {
    message,
    where,
    stack: err.stack?.slice(0, 1500),
    page: location.pathname,
    agent: navigator.userAgent,
  });
}

/** Catches errors nobody caught (window.onerror + unhandled promise rejections). Called once at start-up. */
export function installErrorReporting(): void {
  window.addEventListener('error', (e) => {
    if (isNoise(e.message, e.filename)) return;
    reportError(e.error ?? e.message, 'window');
  });
  window.addEventListener('unhandledrejection', (e) => reportError(e.reason, 'promise'));
}

/** Tests only. */
export function resetTelemetry(): void {
  sentSteps.clear();
  sentErrors.clear();
}
