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
