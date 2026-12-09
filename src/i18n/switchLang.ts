import { getLang, setLang, type Lang } from './index';

/**
 * A language switch the user asked for, done behind a short curtain (ui/LangCurtain): the curtain fades in, the
 * language (and the page direction) changes under it, and the curtain fades out – the child never sees the screen
 * flip from right-to-left to left-to-right. With reduced motion, or with no curtain on the page (tests), the
 * language simply changes at once.
 */
let pending: Lang | null = null;
const listeners = new Set<() => void>();

function reducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

export function switchLang(lang: Lang): void {
  if (lang === getLang() || pending) return;
  if (listeners.size === 0 || reducedMotion()) {
    setLang(lang);
    return;
  }
  pending = lang;
  listeners.forEach((listener) => listener());
}

/** The language the curtain is switching to, or null. */
export function getPendingLang(): Lang | null {
  return pending;
}

/** Called by the curtain once it has faded out again. */
export function finishLangSwitch(): void {
  pending = null;
  listeners.forEach((listener) => listener());
}

export function subscribeLangSwitch(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
