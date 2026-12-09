import type { Lang } from '../i18n';
import type { Hero, Story } from '../types/hero';
import { openIndexedDb, type KvBackend } from './localDb';

/**
 * The ONLY module that touches localStorage (and, through localDb.ts, IndexedDB).
 * Every read is defensive: corrupt / missing data falls back to an empty list instead of crashing.
 *
 * Heroes, stories and coloring pages live in IndexedDB (no ~5 MB localStorage ceiling). The API stays
 * synchronous: `hydrateStorage()` loads the current user's data into memory once, before the lab opens;
 * reads come from memory and every write is persisted in the background. Without IndexedDB (tests, very
 * old browsers) everything falls back to localStorage. Settings always stay in localStorage (tiny).
 *
 * Accounts: data is kept per signed-in user (`setStorageScope`) and every change is also sent to the
 * cloud through the sync handler (services/cloud.ts). The cloud is the source of truth on sign-in.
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
  /** Lab sound effects (pops, whooshes, fanfare). */
  sounds: boolean;
  /** App language the user CHOSE (i18n/index.ts). Missing = never chosen: the device region decides on every start. */
  lang?: Lang;
  /** פרופסור ינשופי's "try a story" invite on the hero card was shown (once ever – services/storyNudge.ts). */
  storyInviteSeen?: boolean;
  /** 📣 The `?src=` of the first link that brought this device (services/source.ts) – sent with the sign-up. */
  source?: string;
}

/**
 * The "הקרא לי" voice for everyone (Gemini prebuilt voice). Erinome was picked by ear (Dec 2026) as the most natural
 * Israeli Hebrew together with the he-IL language code. There is no voice picker, so an old saved choice is ignored.
 */
export const DEFAULT_TTS_VOICE = 'Erinome';
const DEFAULT_SETTINGS: AppSettings = { demoMode: false, sounds: true };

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
  writeData('heroes', data.heroes);
  writeData('stories', data.stories);
  writeData('coloring', data.coloring);
}

/* ---------- big local store (IndexedDB + memory copy) ---------- */

let backend: KvBackend | null = null;
let backendTried = false;
const memory = new Map<string, unknown>();
let pending: Promise<void> = Promise.resolve();

/**
 * Loads the current scope's heroes / stories / coloring into memory. Call (and await) before showing
 * the lab, and again after `setStorageScope`. The first time, data that is still in localStorage is
 * moved over to IndexedDB (and removed from localStorage, freeing its space).
 * `customBackend` is for tests.
 */
export async function hydrateStorage(customBackend?: KvBackend | null): Promise<void> {
  if (customBackend !== undefined) {
    backend = customBackend;
    backendTried = true;
  } else if (!backendTried) {
    backend = await openIndexedDb();
    backendTried = true;
  }
  const db = backend;
  if (!db) return;
  await pending;
  for (const name of ['heroes', 'stories', 'coloring'] as const) {
    const key = dataKey(name);
    if (memory.has(key)) continue; // already loaded – memory is always the newest copy
    try {
      let value = await db.get(key);
      if (value === undefined) {
        const legacy = readJson<unknown>(key, undefined);
        if (legacy !== undefined) {
          await db.set(key, legacy);
          localStorage.removeItem(key);
          value = legacy;
        }
      }
      if (value !== undefined) memory.set(key, value);
    } catch {
      // unreadable → this list starts empty; the cloud copy (if any) refills it on sign-in
    }
  }
}

/* ---------- read-aloud recordings (kept on this device, so each page is paid for once) ---------- */

const SPEECH_INDEX = 'superhero-lab:speech-index:v1';
/** ~300 pages (about 150 MB of audio at most); the oldest recordings are dropped first. */
export const MAX_SPEECH_RECORDINGS = 300;
let speechIndex: string[] | null = null;

/** Short stable key for a page's text + voice. v2 = recorded with the he-IL language code (older ones are not reused). */
export function speechKey(voice: string, text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return `superhero-lab:speech:v2:${voice}:${text.length}:${(h >>> 0).toString(36)}`;
}

/** A saved recording, or null (none / no IndexedDB). Never throws. */
export async function loadSpeech(key: string): Promise<Blob | null> {
  if (!backendTried) await hydrateStorage();
  try {
    const value = await backend?.get(key);
    return value instanceof Blob ? value : null;
  } catch {
    return null;
  }
}

/** Keeps a recording; drops the oldest beyond MAX_SPEECH_RECORDINGS. Best effort, never throws. */
export async function saveSpeech(key: string, audio: Blob, limit = MAX_SPEECH_RECORDINGS): Promise<void> {
  const db = backend;
  if (!db) return;
  try {
    if (!speechIndex) {
      const stored = await db.get(SPEECH_INDEX);
      speechIndex = Array.isArray(stored) ? stored.filter((k): k is string => typeof k === 'string') : [];
    }
    await db.set(key, audio);
    speechIndex = [...speechIndex.filter((k) => k !== key), key];
    while (speechIndex.length > limit) {
      const oldest = speechIndex.shift()!;
      await db.delete?.(oldest);
    }
    await db.set(SPEECH_INDEX, speechIndex);
  } catch {
    // full / blocked storage just means paying for this page again next time
  }
}

/** Waits until every background write reached IndexedDB (tests / before leaving). */
export function flushStorage(): Promise<void> {
  return pending;
}

/** Test helper: forget the memory copy and the chosen backend. */
export function resetStorageForTests(): void {
  memory.clear();
  speechIndex = null;
  backend = null;
  backendTried = false;
  pending = Promise.resolve();
}

function readData<T>(name: DataKey, fallback: T): T {
  const key = dataKey(name);
  if (backend) return memory.has(key) ? (memory.get(key) as T) : fallback;
  return readJson(key, fallback);
}

/** Returns false only when the write was refused right away (localStorage fallback full). */
function writeData(name: DataKey, value: unknown): boolean {
  const key = dataKey(name);
  const db = backend;
  if (!db) return writeJson(key, value);
  memory.set(key, value);
  pending = pending
    .then(() => db.set(key, value))
    .catch((error: unknown) => console.warn('storage: saving on this device failed', error));
  return true;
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
  const list = readData<unknown>('heroes', []);
  return Array.isArray(list) ? (list as Hero[]) : [];
}

/** Insert or update (by id). Newest heroes first. */
export function saveHero(hero: Hero): boolean {
  const rest = loadHeroes().filter((h) => h.id !== hero.id);
  sync?.heroSaved(hero);
  return writeData('heroes', [hero, ...rest]);
}

export function getHero(id: string): Hero | undefined {
  return loadHeroes().find((h) => h.id === id);
}

/** Deletes the hero and all of its stories. */
export function deleteHero(id: string): boolean {
  const ok = writeData(
    'heroes',
    loadHeroes().filter((h) => h.id !== id),
  );
  writeData(
    'stories',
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
  const store = readData<ColoringStore>('coloring', {});
  const url = store && typeof store === 'object' ? store[coloringKey(heroId, variant)] : undefined;
  return typeof url === 'string' && url.startsWith('data:image/') ? url : null;
}

/** Saves the line art; older variants of the same hero are dropped. Returns false when storage is full. */
export function saveColoring(heroId: string, variant: number, url: string): boolean {
  const store = readData<ColoringStore>('coloring', {});
  const next = Object.fromEntries(Object.entries(store ?? {}).filter(([k]) => !k.startsWith(`${heroId}|`)));
  next[coloringKey(heroId, variant)] = url;
  sync?.coloringSaved(heroId, variant, url);
  return writeData('coloring', next);
}

export function deleteColoring(heroId: string): void {
  const store = readData<ColoringStore>('coloring', {});
  if (!store || typeof store !== 'object') return;
  writeData('coloring', Object.fromEntries(Object.entries(store).filter(([k]) => !k.startsWith(`${heroId}|`))));
}

/* ---------- Stories ---------- */

/** All stories, or the stories of one hero (their own books and books they joined as a friend). */
export function loadStories(heroId?: string): Story[] {
  const list = readData<unknown>('stories', []);
  const stories = Array.isArray(list) ? (list as Story[]) : [];
  // A shared book (two heroes) is listed under both of them.
  return heroId ? stories.filter((s) => s.heroId === heroId || s.friend?.heroId === heroId) : stories;
}

export function saveStory(story: Story): boolean {
  const rest = loadStories().filter((s) => s.id !== story.id);
  sync?.storySaved(story);
  return writeData('stories', [story, ...rest]);
}

export function deleteStory(id: string): boolean {
  sync?.storyDeleted(id);
  return writeData(
    'stories',
    loadStories().filter((s) => s.id !== id),
  );
}

/* ---------- Settings ---------- */

export function loadSettings(): AppSettings {
  return { ...DEFAULT_SETTINGS, ...readJson<Partial<AppSettings>>(STORAGE_KEYS.settings, {}) };
}

/** Saves only the given settings; the others keep their stored values (e.g. the language set elsewhere). */
export function saveSettings(changes: Partial<AppSettings>): boolean {
  return writeJson(STORAGE_KEYS.settings, { ...loadSettings(), ...changes });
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
  const coloring = readData<Record<string, string>>('coloring', {});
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
  if (!writeData('heroes', mergedHeroes) || !writeData('stories', mergedStories)) {
    return { ok: false, heroes: 0, stories: 0, error: 'full' };
  }
  if (isObject(data.coloring)) {
    const current = readData<Record<string, string>>('coloring', {});
    const incoming = Object.fromEntries(
      Object.entries(data.coloring).filter(([k, v]) => typeof v === 'string' && v.startsWith('data:image/') && incomingIds.has(k.split('|')[0])),
    );
    writeData('coloring', { ...(isObject(current) ? current : {}), ...incoming }); // best effort
  }
  return { ok: true, heroes: heroes.length, stories: stories.length };
}
