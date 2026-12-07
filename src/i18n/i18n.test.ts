import { afterEach, describe, expect, it } from 'vitest';
import { saveSettings } from '../services/storage';
import { en } from './en';
import { he } from './he';
import { getLang, initLang, setLang, subscribeLang, t, translate } from './index';

afterEach(() => setLang('he'));

describe('i18n', () => {
  it('Hebrew and English have exactly the same keys', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(he).sort());
  });

  it('every English text is filled in and has the same {placeholders} as the Hebrew', () => {
    const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
    for (const key of Object.keys(he) as (keyof typeof he)[]) {
      expect(en[key].trim(), key).not.toBe('');
      expect(placeholders(en[key]), key).toEqual(placeholders(he[key]));
    }
  });

  it('fills in values', () => {
    expect(translate('he', 'nav.gallery', { count: 3 })).toBe('גלריה (3)');
    expect(translate('en', 'nav.gallery', { count: 3 })).toBe('Gallery (3)');
  });

  it('starts in Hebrew, switches the page direction and remembers the choice', () => {
    initLang();
    expect(getLang()).toBe('he');
    expect(document.documentElement.dir).toBe('rtl');

    let changes = 0;
    const stop = subscribeLang(() => changes++);
    setLang('en');
    stop();
    expect(changes).toBe(1);
    expect(t('nav.lab')).toBe('Lab');
    expect(document.documentElement.dir).toBe('ltr');
    expect(document.documentElement.lang).toBe('en');
    expect(document.title).toContain('Superhero Lab');

    initLang(); // a new visit
    expect(getLang()).toBe('en');
  });

  it('an unknown saved language falls back to Hebrew', () => {
    saveSettings({ lang: 'fr' as never });
    initLang();
    expect(getLang()).toBe('he');
  });
});
