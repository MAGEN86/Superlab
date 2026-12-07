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

/** What the device says about where the user is: its languages (e.g. "en-IL") and time zone. */
export interface DeviceHints {
  languages: readonly string[];
  timeZone?: string;
}

function deviceHints(): DeviceHints {
  const languages = typeof navigator === 'undefined' ? [] : navigator.languages?.length ? navigator.languages : [navigator.language ?? ''];
  let timeZone: string | undefined;
  try {
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    timeZone = undefined;
  }
  return { languages, timeZone };
}

/**
 * First start (no saved choice): Hebrew for a device set to Israel – a Hebrew language ("he" / old "iw"), the
 * region IL (e.g. "en-IL") or an Israeli time zone – and English everywhere else.
 */
export function langFromDevice({ languages, timeZone }: DeviceHints = deviceHints()): Lang {
  const israel = languages.some((tag) => /^(he|iw)\b|-IL\b/i.test(tag)) || timeZone === 'Asia/Jerusalem' || timeZone === 'Asia/Tel_Aviv';
  return israel ? 'he' : 'en';
}

/**
 * The language the user chose (saved by setLang), otherwise the device region's (not saved – a phone that moves
 * to Israel still follows its region until the user picks a language). Call once before the first render.
 */
export function initLang(hints?: DeviceHints): void {
  const saved: unknown = loadSettings().lang;
  current = saved === 'en' || saved === 'he' ? saved : langFromDevice(hints);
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
