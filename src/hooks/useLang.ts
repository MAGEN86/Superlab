import { useCallback, useSyncExternalStore } from 'react';
import { getLang, translate, subscribeLang, type Lang, type MessageKey } from '../i18n';

/** The current app language; re-renders when it changes. */
export function useLang(): Lang {
  return useSyncExternalStore(subscribeLang, getLang);
}

/** `t('key', { vars })` in the current language; the component re-renders when the language changes. */
export function useT(): (key: MessageKey, vars?: Record<string, string | number>) => string {
  const lang = useLang();
  return useCallback((key, vars) => translate(lang, key, vars), [lang]);
}
