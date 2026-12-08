/**
 * After a new version is deployed, an app that was already open still asks for the OLD screen files
 * (ActivityStudio-abc123.js…), which no longer exist → "Failed to fetch dynamically imported module".
 * Then the page is reloaded ONCE (the service worker fetches pages network-first, so the new version comes in).
 * A reload is allowed once a minute (sessionStorage) so a really broken file can never loop.
 */

const KEY = 'lab-update-reload';
const PAUSE_MS = 60_000;

/** Chrome / Firefox / Safari wording for a screen file that could not be loaded. */
export function isStaleFileError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '');
  return /dynamically imported module|Importing a module script failed|Unable to preload CSS|Loading (CSS )?chunk/i.test(message);
}

/** Reloads the page unless it already did so in the last minute. True when a reload was started. */
export function reloadOnce(reload: () => void = () => window.location.reload(), now = Date.now()): boolean {
  try {
    const last = Number(sessionStorage.getItem(KEY) ?? 0);
    if (now - last < PAUSE_MS) return false;
    sessionStorage.setItem(KEY, String(now));
  } catch {
    return false; // no sessionStorage → never risk a reload loop
  }
  reload();
  return true;
}

/** Wraps a lazy screen's import: a missing old file reloads the app instead of showing the "oops" screen. */
export function loadScreen<T>(load: () => Promise<T>, reload?: () => void): () => Promise<T> {
  return () =>
    load().catch((error: unknown) => {
      if (isStaleFileError(error) && reloadOnce(reload)) return new Promise<T>(() => {}); // the page is reloading
      throw error;
    });
}
