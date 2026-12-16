/**
 * 🩹 A WHITE BAND LEFT ON THE SCREEN (Dec 2026): in the Play app (full screen, sticky immersive) some phones leave a
 * pale "ghost" of a system window – the volume panel after switching ring → vibrate – over the page: that part of
 * the screen is never drawn again. The app can't see the panel, so it asks for a FULL redraw whenever something
 * around it changes (resize, focus, back on the screen, orientation) and, gently, every few seconds while shown.
 *
 * The redraw: a transparent full-screen layer for two frames – the whole screen is marked "changed" and painted
 * again. No layout, no scrolling, nothing to see or tap (pointer-events: none).
 */

/** How often to redraw anyway while the app is on the screen (the panel sends the page no event). */
export const REPAINT_EVERY_MS = 4000;

let pending = false;

/** Redraws the whole screen once (two frames of an invisible full-screen layer). */
export function repaintScreen(): void {
  if (pending || typeof document === 'undefined' || !document.body) return;
  pending = true;
  const layer = document.createElement('div');
  layer.setAttribute('aria-hidden', 'true');
  layer.style.cssText = 'position:fixed;inset:0;z-index:2147483647;pointer-events:none;background:rgba(0,0,0,0.004)';
  document.body.appendChild(layer);
  const done = () => {
    layer.remove();
    pending = false;
  };
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => requestAnimationFrame(done));
  else setTimeout(done, 32);
}

/** Redraw now and twice more while a system window fades away. */
function repaintSoon(): void {
  repaintScreen();
  setTimeout(repaintScreen, 350);
  setTimeout(repaintScreen, 1200);
}

/** Starts the redraws (the Play app only – a normal browser never needs it). Returns a stop function (tests). */
export function watchScreenRepaint(isPlayApp: boolean): () => void {
  if (!isPlayApp || typeof window === 'undefined') return () => {};
  const onVisible = () => document.visibilityState === 'visible' && repaintSoon();
  window.addEventListener('resize', repaintSoon);
  window.addEventListener('focus', repaintSoon);
  window.addEventListener('orientationchange', repaintSoon);
  window.visualViewport?.addEventListener('resize', repaintSoon);
  document.addEventListener('visibilitychange', onVisible);
  const timer = setInterval(() => document.visibilityState === 'visible' && repaintScreen(), REPAINT_EVERY_MS);
  return () => {
    window.removeEventListener('resize', repaintSoon);
    window.removeEventListener('focus', repaintSoon);
    window.removeEventListener('orientationchange', repaintSoon);
    window.visualViewport?.removeEventListener('resize', repaintSoon);
    document.removeEventListener('visibilitychange', onVisible);
    clearInterval(timer);
  };
}
