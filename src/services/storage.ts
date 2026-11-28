import type { Hero, Story } from '../types/hero';

/**
 * The ONLY module that touches localStorage.
 * Every read is defensive: corrupt / missing data falls back to an empty list instead of crashing.
 */

export const STORAGE_KEYS = {
  heroes: 'superhero-lab:heroes:v1',
  stories: 'superhero-lab:stories:v1',
  settings: 'superhero-lab:settings:v1',
} as const;

export interface AppSettings {
  /** Parent toggle: force Mock Mode even when API keys exist. */
  demoMode: boolean;
  /** Gemini prebuilt voice for "הקרא לי". */
  ttsVoice: string;
  /** Lab sound effects (pops, whooshes, fanfare). */
  sounds: boolean;
}

export const DEFAULT_TTS_VOICE = 'Kore';
const DEFAULT_SETTINGS: AppSettings = { demoMode: false, ttsVoice: DEFAULT_TTS_VOICE, sounds: true };

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

/** Returns false when the browser refused the write (quota / private mode). */
function writeJson(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/* ---------- Heroes ---------- */

export function loadHeroes(): Hero[] {
  const list = readJson<unknown>(STORAGE_KEYS.heroes, []);
  return Array.isArray(list) ? (list as Hero[]) : [];
}

/** Insert or update (by id). Newest heroes first. */
export function saveHero(hero: Hero): boolean {
  const rest = loadHeroes().filter((h) => h.id !== hero.id);
  return writeJson(STORAGE_KEYS.heroes, [hero, ...rest]);
}

export function getHero(id: string): Hero | undefined {
  return loadHeroes().find((h) => h.id === id);
}

/** Deletes the hero and all of its stories. */
export function deleteHero(id: string): boolean {
  const ok = writeJson(
    STORAGE_KEYS.heroes,
    loadHeroes().filter((h) => h.id !== id),
  );
  writeJson(
    STORAGE_KEYS.stories,
    loadStories().filter((s) => s.heroId !== id),
  );
  return ok;
}

/* ---------- Stories ---------- */

export function loadStories(heroId?: string): Story[] {
  const list = readJson<unknown>(STORAGE_KEYS.stories, []);
  const stories = Array.isArray(list) ? (list as Story[]) : [];
  return heroId ? stories.filter((s) => s.heroId === heroId) : stories;
}

export function saveStory(story: Story): boolean {
  const rest = loadStories().filter((s) => s.id !== story.id);
  return writeJson(STORAGE_KEYS.stories, [story, ...rest]);
}

export function deleteStory(id: string): boolean {
  return writeJson(
    STORAGE_KEYS.stories,
    loadStories().filter((s) => s.id !== id),
  );
}

/* ---------- Settings ---------- */

export function loadSettings(): AppSettings {
  return { ...DEFAULT_SETTINGS, ...readJson<Partial<AppSettings>>(STORAGE_KEYS.settings, {}) };
}

export function saveSettings(settings: AppSettings): boolean {
  return writeJson(STORAGE_KEYS.settings, settings);
}
