import { loadSettings, saveSettings } from '../services/storage';
import { en } from './en';
import { he, type MessageKey } from './he';

export type { MessageKey } from './he';

/** App languages. Hebrew is the default (and right-to-left); English is left-to-right. */
export type Lang = 'he' | 'en';

export const LANG_DIR: Record<Lang, 'rtl' | 'ltr'> = { he: 'rtl', en: 'ltr' };

const MESSAGES: Record<Lang, Record<MessageKey, string>> = { he, en };

let current: Lang = 'he';
const listeners = new Set<() => void>();

/** `{name}` in a message → vars.name. A missing value leaves the placeholder as it is. */
export function translate(lang: Lang, key: MessageKey, vars?: Record<string, string | number>): string {
  const text = MESSAGES[lang][key] ?? he[key];
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (match, name: string) => (name in vars ? String(vars[name]) : match));
}

/** A text in the current language (services and other non-React code; components use the useT hook). */
export function t(key: MessageKey, vars?: Record<string, string | number>): string {
  return translate(current, key, vars);
}

export function getLang(): Lang {
  return current;
}

export function isRtl(lang: Lang = current): boolean {
  return LANG_DIR[lang] === 'rtl';
}

/** <html lang / dir>, the tab title and the page description follow the language. */
function applyToDocument(): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.lang = current;
  root.dir = LANG_DIR[current];
  document.title = `${t('app.title')} 🦸`;
  document.querySelector('meta[name="description"]')?.setAttribute('content', t('app.description'));
}

/**
 * The saved language (Hebrew when none was chosen). Call once before the first render.
 * No automatic choice from the device language yet: only a few screens are translated so far.
 */
export function initLang(): void {
  const saved: unknown = loadSettings().lang;
  current = saved === 'en' ? 'en' : 'he';
  applyToDocument();
}

export function setLang(lang: Lang): void {
  if (lang === current) return;
  current = lang;
  saveSettings({ lang });
  applyToDocument();
  listeners.forEach((listener) => listener());
}

export function subscribeLang(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
