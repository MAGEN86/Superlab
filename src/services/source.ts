import { loadSettings, saveSettings } from './storage';

/**
 * 📣 Where new users come from (no third-party tracker – kids' app).
 * A link with `?src=<name>` (or `utm_source`) – the share messages add `share-hero` / `share-book` /
 * `share-coloring`, the owner makes his own (`?src=fb-moms`, `?src=ganenet`…) – is remembered on the device on the
 * FIRST visit (it survives the Google sign-in round trip), then sent once with the sign-up (request-access). The
 * server logs it and the admin page counts new users per source ("📣 מאיפה הגיעו").
 */

/** The published site: shares from the old vercel.app address still point here. */
export const SITE_URL = 'https://superlab-app.com';

/**
 * The short share addresses of older messages (superlab-app.com/h → the site with ?src=share-hero). New shares use the
 * clean site address (shareLink); these stay so links already sent in chats keep working and are still counted.
 * vercel.json redirects them on the server; captureSource reads them too (local dev).
 */
export const SHARE_PATHS = { 'share-hero': 'h', 'share-book': 'b', 'share-coloring': 'c' } as const;
export type ShareSource = keyof typeof SHARE_PATHS;

/** Lower-case letters, digits, "-" and "_", at most 32 – anything else is ignored. */
export function cleanSource(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const value = raw.trim().toLowerCase();
  return /^[a-z0-9_-]{1,32}$/.test(value) ? value : null;
}

/** Called once at start-up: keeps the first source ever seen and takes the parameter out of the address bar. */
export function captureSource(): void {
  if (typeof location === 'undefined') return;
  const url = new URL(location.href);
  const short = (Object.keys(SHARE_PATHS) as ShareSource[]).find((s) => url.pathname === `/${SHARE_PATHS[s]}`);
  if (!short && !url.searchParams.has('src') && !url.searchParams.has('utm_source')) return;
  const found = short ?? cleanSource(url.searchParams.get('src') ?? url.searchParams.get('utm_source'));
  if (found && !loadSettings().source) saveSettings({ source: found });
  for (const key of ['src', 'utm_source', 'utm_medium', 'utm_campaign']) url.searchParams.delete(key);
  history.replaceState(history.state, '', (short ? '/' : url.pathname) + url.search + url.hash);
}

/** The remembered source (or undefined) – sent with the sign-up. */
export function savedSource(): string | undefined {
  return loadSettings().source;
}

/**
 * The site link for a share message: the clean address, https://superlab-app.com – no path, no source (the owner's
 * choice, Dec 2026: no need to count where users come from for now). Local development keeps its own address.
 */
export function shareLink(origin = typeof location === 'undefined' ? '' : location.origin): string {
  if (!origin) return '';
  return /\.vercel\.app$/.test(new URL(origin).hostname) ? SITE_URL : new URL(origin).origin;
}
