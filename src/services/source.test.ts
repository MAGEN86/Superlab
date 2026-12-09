import { afterEach, describe, expect, it } from 'vitest';
import { loadSettings, saveSettings } from './storage';
import { captureSource, cleanSource, savedSource, shareLink, SITE_URL } from './source';

afterEach(() => {
  saveSettings({ source: undefined });
  history.replaceState(null, '', '/');
});

describe('source (📣 where new users come from)', () => {
  it('keeps only short, plain names', () => {
    expect(cleanSource(' FB-Moms ')).toBe('fb-moms');
    expect(cleanSource('share_book')).toBe('share_book');
    expect(cleanSource('<script>')).toBeNull();
    expect(cleanSource('x'.repeat(33))).toBeNull();
    expect(cleanSource(undefined)).toBeNull();
  });

  it('remembers the FIRST source and cleans the address bar', () => {
    history.replaceState(null, '', '/?src=share-book&x=1#top');
    captureSource();
    expect(savedSource()).toBe('share-book');
    expect(location.search).toBe('?x=1');
    expect(location.hash).toBe('#top');

    history.replaceState(null, '', '/?utm_source=ganenet');
    captureSource();
    expect(loadSettings().source).toBe('share-book'); // the first one stays
    expect(location.search).toBe('');
  });

  it('a short share address counts as its source and becomes the home page', () => {
    history.replaceState(null, '', '/b');
    captureSource();
    expect(savedSource()).toBe('share-book');
    expect(location.pathname).toBe('/');
  });

  it('share links are short and carry their source; the old vercel.app address points to the real site', () => {
    expect(shareLink('share-hero', 'https://superlab-app.com')).toBe('https://superlab-app.com/h');
    expect(shareLink('share-book', 'https://superlab-omega.vercel.app')).toBe(`${SITE_URL}/b`);
    expect(shareLink('share-coloring', 'http://localhost:5173')).toBe('http://localhost:5173/c');
    expect(shareLink('share-hero', '')).toBe('');
  });
});
