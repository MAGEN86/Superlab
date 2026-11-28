import type { Hero, Story } from '../types/hero';

/**
 * The ONLY module that touches localStorage.
 * Every read is defensive: corrupt / missing data falls back to an empty list instead of crashing.
 *
 * Accounts: heroes, stories and coloring pages are kept per signed-in user (`setStorageScope`) and every
 * change is also sent to the cloud through the sync handler (services/cloud.ts). localStorage is the fast
 * local copy; the cloud is the source of truth on sign-in.
 */

export const STORAGE_KEYS = {
  heroes: 'superhero-lab:heroes:v1',
  stories: 'superhero-lab:stories:v1',
  settings: 'superhero-lab:settings:v1',
  /** AI coloring-page line art per hero: { "<heroId>|<variant>": pngDataUrl }. */
  coloring: 'superhero-lab:coloring:v1',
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

/* ---------- per-user scope + cloud sync hooks ---------- */

let scope = '';

/** Signed-in user id ('' = no accounts / local development). Data of different users never mixes. */
export function setStorageScope(userId: string): void {
  scope = userId;
}

type DataKey = 'heroes' | 'stories' | 'coloring';
const dataKey = (name: DataKey) => (scope ? `${STORAGE_KEYS[name]}:${scope}` : STORAGE_KEYS[name]);

export interface SyncHandler {
  heroSaved(hero: Hero): void;
  /** The hero and its stories / coloring page are gone. */
  heroDeleted(id: string): void;
  storySaved(story: Story): void;
  storyDeleted(id: string): void;
  coloringSaved(heroId: string, variant: number, url: string): void;
}

let sync: SyncHandler | null = null;

export function setSyncHandler(handler: SyncHandler | null): void {
  sync = handler;
}

/** Replaces this user's local copy with the cloud data (on sign-in). */
export function replaceLocalData(data: { heroes: Hero[]; stories: Story[]; coloring: Record<string, string> }): void {
  writeJson(dataKey('heroes'), data.heroes);
  writeJson(dataKey('stories'), data.stories);
  writeJson(dataKey('coloring'), data.coloring);
}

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
  const list = readJson<unknown>(dataKey('heroes'), []);
  return Array.isArray(list) ? (list as Hero[]) : [];
}

/** Insert or update (by id). Newest heroes first. */
export function saveHero(hero: Hero): boolean {
  const rest = loadHeroes().filter((h) => h.id !== hero.id);
  sync?.heroSaved(hero);
  return writeJson(dataKey('heroes'), [hero, ...rest]);
}

export function getHero(id: string): Hero | undefined {
  return loadHeroes().find((h) => h.id === id);
}

/** Deletes the hero and all of its stories. */
export function deleteHero(id: string): boolean {
  const ok = writeJson(
    dataKey('heroes'),
    loadHeroes().filter((h) => h.id !== id),
  );
  writeJson(
    dataKey('stories'),
    loadStories().filter((s) => s.heroId !== id),
  );
  deleteColoring(id);
  sync?.heroDeleted(id);
  return ok;
}

/* ---------- Coloring pages (AI line art is paid – keep it so each hero pays only once) ---------- */

type ColoringStore = Record<string, string>;
const coloringKey = (heroId: string, variant: number) => `${heroId}|${variant}`;

export function loadColoring(heroId: string, variant: number): string | null {
  const store = readJson<ColoringStore>(dataKey('coloring'), {});
  const url = store && typeof store === 'object' ? store[coloringKey(heroId, variant)] : undefined;
  return typeof url === 'string' && url.startsWith('data:image/') ? url : null;
}

/** Saves the line art; older variants of the same hero are dropped. Returns false when storage is full. */
export function saveColoring(heroId: string, variant: number, url: string): boolean {
  const store = readJson<ColoringStore>(dataKey('coloring'), {});
  const next = Object.fromEntries(Object.entries(store ?? {}).filter(([k]) => !k.startsWith(`${heroId}|`)));
  next[coloringKey(heroId, variant)] = url;
  sync?.coloringSaved(heroId, variant, url);
  return writeJson(dataKey('coloring'), next);
}

export function deleteColoring(heroId: string): void {
  const store = readJson<ColoringStore>(dataKey('coloring'), {});
  if (!store || typeof store !== 'object') return;
  writeJson(dataKey('coloring'), Object.fromEntries(Object.entries(store).filter(([k]) => !k.startsWith(`${heroId}|`))));
}

/* ---------- Stories ---------- */

export function loadStories(heroId?: string): Story[] {
  const list = readJson<unknown>(dataKey('stories'), []);
  const stories = Array.isArray(list) ? (list as Story[]) : [];
  return heroId ? stories.filter((s) => s.heroId === heroId) : stories;
}

export function saveStory(story: Story): boolean {
  const rest = loadStories().filter((s) => s.id !== story.id);
  sync?.storySaved(story);
  return writeJson(dataKey('stories'), [story, ...rest]);
}

export function deleteStory(id: string): boolean {
  sync?.storyDeleted(id);
  return writeJson(
    dataKey('stories'),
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

/* ---------- Backup to a file ---------- */

export const BACKUP_FORMAT = 'superhero-lab-backup';

export interface Backup {
  format: typeof BACKUP_FORMAT;
  version: 1;
  createdAt: string;
  heroes: Hero[];
  stories: Story[];
  coloring: Record<string, string>;
}

/** Everything the child made (heroes, books, saved coloring pages). Settings stay on this device. */
export function createBackup(now = new Date()): Backup {
  const coloring = readJson<Record<string, string>>(dataKey('coloring'), {});
  return {
    format: BACKUP_FORMAT,
    version: 1,
    createdAt: now.toISOString(),
    heroes: loadHeroes(),
    stories: loadStories(),
    coloring: coloring && typeof coloring === 'object' ? coloring : {},
  };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const looksLikeHero = (h: unknown): h is Hero =>
  isObject(h) && typeof h.id === 'string' && typeof h.name === 'string' && typeof h.imageUrl === 'string' && Array.isArray(h.animals);
const looksLikeStory = (s: unknown): s is Story =>
  isObject(s) && typeof s.id === 'string' && typeof s.heroId === 'string' && Array.isArray(s.pages);

export interface RestoreResult {
  ok: boolean;
  heroes: number;
  stories: number;
  /** Why it failed: not a backup file / storage full. */
  error?: 'invalid' | 'full';
}

/**
 * Restores a backup file's text. Merges into what is already here (same id = the backup's version wins),
 * so nothing on this device is lost. Untrusted input: everything is validated.
 */
export function restoreBackup(text: string): RestoreResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, heroes: 0, stories: 0, error: 'invalid' };
  }
  if (!isObject(data) || data.format !== BACKUP_FORMAT || !Array.isArray(data.heroes)) {
    return { ok: false, heroes: 0, stories: 0, error: 'invalid' };
  }
  const heroes = data.heroes.filter(looksLikeHero);
  const heroIds = new Set([...heroes.map((h) => h.id), ...loadHeroes().map((h) => h.id)]);
  const stories = (Array.isArray(data.stories) ? data.stories : []).filter(looksLikeStory).filter((s) => heroIds.has(s.heroId));
  const incomingIds = new Set(heroes.map((h) => h.id));
  const incomingStoryIds = new Set(stories.map((s) => s.id));
  const mergedHeroes = [...heroes, ...loadHeroes().filter((h) => !incomingIds.has(h.id))];
  const mergedStories = [...stories, ...loadStories().filter((s) => !incomingStoryIds.has(s.id))];
  if (!writeJson(dataKey('heroes'), mergedHeroes) || !writeJson(dataKey('stories'), mergedStories)) {
    return { ok: false, heroes: 0, stories: 0, error: 'full' };
  }
  if (isObject(data.coloring)) {
    const current = readJson<Record<string, string>>(dataKey('coloring'), {});
    const incoming = Object.fromEntries(
      Object.entries(data.coloring).filter(([k, v]) => typeof v === 'string' && v.startsWith('data:image/') && incomingIds.has(k.split('|')[0])),
    );
    writeJson(dataKey('coloring'), { ...(isObject(current) ? current : {}), ...incoming }); // best effort
  }
  return { ok: true, heroes: heroes.length, stories: stories.length };
}
