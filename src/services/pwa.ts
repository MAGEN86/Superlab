/**
 * Installable app (PWA / the Android app shell): registers /sw.js on the published build only –
 * never in dev, where a service worker would serve stale files during development.
 */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // no offline screen – the app works the same
    });
  });
}
