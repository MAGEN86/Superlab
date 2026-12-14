/**
 * While a hero / book is being made, the phone's back button must not leave it: in the Play app (TWA) the last "back"
 * closes the app, and a closed app stops drawing. `holdScreen()` puts a guard entry on the browser history; a back
 * press while held lands there, puts the guard back and tells the loader to say "one moment" (subscribeBlockedBack).
 * App.tsx asks `handleGuardPop()` first on every popstate.
 */

const GUARD = 'labHold';
let holds = 0;
/** The next popstate is our own history.back() that removes the guard – nothing to do. */
let skipNextPop = false;
const listeners = new Set<() => void>();

const guardOnTop = () => Boolean((window.history.state as Record<string, unknown> | null)?.[GUARD]);

/** Keeps the child on the loading screen until the returned release() is called. */
export function holdScreen(): () => void {
  holds += 1;
  if (holds === 1 && !guardOnTop()) window.history.pushState({ [GUARD]: true }, '');
  let released = false;
  return () => {
    if (released) return;
    released = true;
    holds = Math.max(0, holds - 1);
    if (holds === 0 && guardOnTop()) {
      skipNextPop = true;
      window.history.back();
    }
  };
}

export const isScreenHeld = (): boolean => holds > 0;

/** "Back" was pressed while held (the loader shows a short note). */
export function subscribeBlockedBack(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Call first in the popstate handler. true = this pop is handled here (the screen must NOT change):
 * - our own removal of the guard;
 * - "back" while held: the guard goes back on top and the loader says "one moment".
 * Landing on an old guard (the screen moved on before it was removed) = an ordinary back, then the guard is skipped.
 */
export function handleGuardPop(): boolean {
  if (skipNextPop) {
    skipNextPop = false;
    return true;
  }
  if (holds > 0) {
    window.history.pushState({ [GUARD]: true }, '');
    listeners.forEach((listener) => listener());
    return true;
  }
  if (guardOnTop()) {
    skipNextPop = true;
    window.history.back();
  }
  return false;
}

/** Tests only. */
export function resetScreenHoldForTests(): void {
  holds = 0;
  skipNextPop = false;
  listeners.clear();
}
