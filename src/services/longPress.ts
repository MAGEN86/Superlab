/**
 * The app runs full screen inside Chrome (Google Play TWA). A long press on a picture opens Chrome's own menu
 * (download, share, "Search with Google Lens") – a way out to the open web for a child. Stops that menu
 * everywhere except where copying makes sense (typing fields, the admin page – `.allow-select`).
 * Text selection itself is switched off in CSS (index.css).
 */
export function blockLongPressMenus(target: Document = document): void {
  target.addEventListener('contextmenu', (event) => {
    if (!allowsMenu(event.target)) event.preventDefault();
  });
}

export function allowsMenu(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('input, textarea, [contenteditable="true"], .allow-select') !== null;
}

/**
 * No pinch-zoom: the page should feel like an app, not a web page a child can zoom off-screen by accident.
 * Android / the Play app obey the viewport tag (index.html) and `touch-action` (index.css); iPhone Safari ignores
 * both, so its pinch gestures (Safari's `gesture*` events, and two-finger touch moves) are stopped here.
 * One-finger scrolling, page turns and tap-to-color are untouched.
 */
export function blockPinchZoom(target: Document = document): void {
  const stop = (event: Event) => event.preventDefault();
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) target.addEventListener(type, stop, { passive: false });
  target.addEventListener(
    'touchmove',
    (event) => {
      if ((event as TouchEvent).touches.length > 1) event.preventDefault();
    },
    { passive: false },
  );
}
