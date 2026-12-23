import type { Lang } from '../i18n';
import type { Hero, Story } from '../types/hero';
import type { PendingWork } from '../types/pending';
import type { KidProfile } from '../types/profile';
import { newerProfile, normalizeProfile } from './profile';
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
  /** A book / hero still being made (types/pending.ts) – this device only, never synced. */
  pending: 'superhero-lab:pending:v1',
  /** Which version (cloud updated_at) of each row this device already has: { "h:<id>" | "s:<id>" | "c:<hero>|<variant>": time }. */
  cloudMarks: 'superhero-lab:cloud-marks:v1',
  /** What was saved / deleted here and is not confirmed in the cloud yet (see "Not in the cloud yet") – sent again later. */
  unsynced: 'superhero-lab:unsynced:v1',
  /** "הפרופיל שלי" (types/profile.ts): nickname, picture, how to address the child, age – synced to the cloud. */
  profile: 'superhero-lab:profile:v1',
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
  /** פרופסור ינשופי's "the flask leads home" tip was closed (once ever – ui/HomeHint). */
  homeHintSeen?: boolean;
  /** 📣 The `?src=` of the first link that brought this device (services/source.ts) – sent with the sign-up. */
  source?: string;
  /** The owner's settings + content as the server last sent them (services/appConfig.ts) – the lab opens with them at once. */
  configCache?: unknown;
  /** The last account the server said is approved: it opens the lab at once next time, checked again in the background. */
  approvedUser?: string;
}

const DEFAULT_SETTINGS: AppSettings = { demoMode: false, sounds: true };

/* ---------- per-user scope + cloud sync hooks ---------- */

let scope = '';

/** Signed-in user id ('' = no accounts / local development). Data of different users never mixes. */
export function setStorageScope(userId: string): void {
  scope = userId;
}

/** The signed-in user whose data storage holds now ('' = none / local development). */
export const storageScope = (): string => scope;

type DataKey = 'heroes' | 'stories' | 'coloring' | 'pending' | 'cloudMarks' | 'profile' | 'unsynced';
const dataKey = (name: DataKey) => (scope ? `${STORAGE_KEYS[name]}:${scope}` : STORAGE_KEYS[name]);

export interface SyncHandler {
  heroSaved(hero: Hero): void;
  /** The hero and its stories / coloring page are gone. */
  heroDeleted(id: string): void;
  storySaved(story: Story): void;
  storyDeleted(id: string): void;
  coloringSaved(heroId: string, variant: number, url: string): void;
  profileSaved(profile: KidProfile): void;
}

let sync: SyncHandler | null = null;

export function setSyncHandler(handler: SyncHandler | null): void {
  sync = handler;
}

/**
 * The lab opens with this device's copy while the cloud copy is still on its way (services/cloud.ts). What the child
 * saves or deletes meanwhile is noted here, so the cloud copy that arrives later never undoes it.
 * null value = deleted; coloring is noted per hero (one page per hero).
 */
interface PullChanges {
  heroes: Map<string, Hero | null>;
  stories: Map<string, Story | null>;
  coloring: Map<string, { variant: number; url: string } | null>;
}
let pullChanges: PullChanges | null = null;

/**
 * The cloud copy is being fetched: note this device's changes from now on (see replaceLocalData). It starts with every
 * change the cloud has not confirmed yet – a hero or book whose upload failed must not vanish when the cloud copy
 * (which does not have it) arrives.
 */
export function startCloudPull(): void {
  const changes: PullChanges = { heroes: new Map(), stories: new Map(), coloring: new Map() };
  for (const [key, { op }] of Object.entries(loadUnsynced())) {
    const id = key.slice(2);
    if (key.startsWith('h:')) {
      const hero = op === 'delete' ? null : getHero(id);
      if (hero !== undefined) changes.heroes.set(id, hero);
      if (hero === null) changes.coloring.set(id, null);
    } else if (key.startsWith('s:')) {
      const story = op === 'delete' ? null : loadStories().find((s) => s.id === id);
      if (story !== undefined) changes.stories.set(id, story);
    } else {
      const page = coloringOf(id);
      if (page) changes.coloring.set(id, page);
    }
  }
  pullChanges = changes;
}

/* ---------- Not in the cloud yet (survives closing the app; services/cloud.ts sends these again) ---------- */

export interface UnsyncedChange {
  op: 'save' | 'delete';
  /** Which change this is: a newer change to the same item gets a new one, so an older upload never confirms it. */
  token: string;
}
/** "h:<hero id>" | "s:<story id>" | "c:<hero id>" (its coloring page) → the change, oldest first. */
export type Unsynced = Record<string, UnsyncedChange>;

export function loadUnsynced(): Unsynced {
  const value = readData<unknown>('unsynced', {});
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Unsynced) : {};
}

let changeCount = 0;

/** Notes a change before it is sent (only with accounts). `drop`: changes this one makes pointless. */
function noteUnsynced(key: string, op: UnsyncedChange['op'], drop: string[] = []): void {
  if (!sync) return;
  const next = { ...loadUnsynced() };
  for (const k of [key, ...drop]) delete next[k];
  next[key] = { op, token: `${Date.now().toString(36)}-${++changeCount}` };
  writeData('unsynced', next);
}

/** The cloud has this change (or there is nothing left to send). A newer change to the same item stays noted. */
export function confirmSynced(key: string, token: string): void {
  const current = loadUnsynced();
  if (current[key]?.token !== token) return;
  const next = { ...current };
  delete next[key];
  writeData('unsynced', next);
}

/** The account was deleted: nothing is left to send. */
export function clearUnsynced(): void {
  writeData('unsynced', {});
}

/** The cloud copy could not be read: stop noting changes (this device's copy stays as it is). */
export function endCloudPull(): void {
  pullChanges = null;
}

const dataListeners = new Set<() => void>();

/** Called when the heroes / books / coloring pages were replaced from the cloud (the screen re-reads them). */
export function subscribeLocalData(listener: () => void): () => void {
  dataListeners.add(listener);
  return () => dataListeners.delete(listener);
}

/** There is a copy of this user's heroes on this device (after hydrateStorage) – the lab can open with it. */
export function hasLocalData(): boolean {
  const key = dataKey('heroes');
  return backend ? memory.has(key) : localStorage.getItem(key) !== null;
}

/** Newest first, the way the lists are kept: changes noted during the pull go on top of the cloud list. */
function mergeList<T extends { id: string }>(cloud: T[], changes: Map<string, T | null>, keep: (item: T) => boolean = () => true): T[] {
  const saved = [...changes.values()].filter((item): item is T => item !== null).reverse();
  return [...saved, ...cloud.filter((item) => !changes.has(item.id))].filter(keep);
}

/** Replaces this user's local copy with the cloud data (on sign-in), keeping what was saved here meanwhile. */
export function replaceLocalData(data: { heroes: Hero[]; stories: Story[]; coloring: Record<string, string> }): void {
  const changes = pullChanges;
  pullChanges = null;
  if (!changes) {
    writeData('heroes', data.heroes);
    writeData('stories', data.stories);
    writeData('coloring', data.coloring);
  } else {
    const deletedHeroes = new Set([...changes.heroes].filter(([, hero]) => hero === null).map(([id]) => id));
    writeData('heroes', mergeList(data.heroes, changes.heroes));
    writeData('stories', mergeList(data.stories, changes.stories, (story) => !deletedHeroes.has(story.heroId)));
    const coloring = { ...data.coloring };
    for (const [heroId, page] of changes.coloring) {
      for (const key of Object.keys(coloring)) if (key.startsWith(`${heroId}|`)) delete coloring[key];
      if (page) coloring[coloringKey(heroId, page.variant)] = page.url;
    }
    writeData('coloring', coloring);
  }
  dataListeners.forEach((listener) => listener());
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
  for (const name of ['heroes', 'stories', 'coloring', 'pending', 'cloudMarks', 'profile', 'unsynced'] as const) {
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
  pullChanges?.heroes.set(hero.id, hero);
  noteUnsynced(`h:${hero.id}`, 'save');
  sync?.heroSaved(hero);
  return writeData('heroes', [hero, ...rest]);
}

export function getHero(id: string): Hero | undefined {
  return loadHeroes().find((h) => h.id === id);
}

/** Deletes the hero and all of its stories. */
export function deleteHero(id: string): boolean {
  const books = loadStories().filter((s) => s.heroId === id);
  const ok = writeData(
    'heroes',
    loadHeroes().filter((h) => h.id !== id),
  );
  writeData(
    'stories',
    loadStories().filter((s) => s.heroId !== id),
  );
  deleteColoring(id);
  pullChanges?.heroes.set(id, null);
  pullChanges?.coloring.set(id, null);
  noteUnsynced(`h:${id}`, 'delete', [`c:${id}`, ...books.map((s) => `s:${s.id}`)]);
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
  pullChanges?.coloring.set(heroId, { variant, url });
  const ok = writeData('coloring', next);
  noteUnsynced(`c:${heroId}`, 'save');
  sync?.coloringSaved(heroId, variant, url);
  return ok;
}

/** The hero's saved coloring page (one per hero), or null. */
export function coloringOf(heroId: string): { variant: number; url: string } | null {
  const found = Object.entries(loadAllColoring()).find(([k]) => k.startsWith(`${heroId}|`));
  return found ? { variant: Number(found[0].slice(heroId.length + 1)), url: found[1] } : null;
}

/** Every saved coloring page of this user: { "<heroId>|<variant>": url }. */
export function loadAllColoring(): ColoringStore {
  const store = readData<ColoringStore>('coloring', {});
  return store && typeof store === 'object' && !Array.isArray(store) ? { ...store } : {};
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
  pullChanges?.stories.set(story.id, story);
  noteUnsynced(`s:${story.id}`, 'save');
  sync?.storySaved(story);
  return writeData('stories', [story, ...rest]);
}

/**
 * Keeps read-aloud niqqud on one of the user's own books (`Story.speech`). A book that is not theirs (the admin page
 * shows other users' books) is left alone. Returns whether it was saved.
 */
export function addStorySpeech(id: string, entries: Readonly<Record<string, string>>): boolean {
  const story = loadStories().find((s) => s.id === id);
  if (!story || Object.keys(entries).length === 0) return false;
  return saveStory({ ...story, speech: { ...story.speech, ...entries } });
}

export function deleteStory(id: string): boolean {
  pullChanges?.stories.set(id, null);
  noteUnsynced(`s:${id}`, 'delete');
  sync?.storyDeleted(id);
  return writeData(
    'stories',
    loadStories().filter((s) => s.id !== id),
  );
}

/* ---------- Work in progress (a book / hero being made – survives closing the app) ---------- */

export function loadPendingWork(): PendingWork {
  const value = readData<unknown>('pending', {});
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as PendingWork) : {};
}

/** Changes only the given part (undefined = that part is done / dropped). */
export function savePendingWork(changes: Partial<PendingWork>): boolean {
  const next: PendingWork = { ...loadPendingWork(), ...changes };
  for (const key of Object.keys(next) as (keyof PendingWork)[]) if (next[key] === undefined) delete next[key];
  return writeData('pending', next);
}

/* ---------- Cloud versions already on this device (services/cloud.ts downloads only what changed) ---------- */

export type CloudMarks = Record<string, string>;

export function loadCloudMarks(): CloudMarks {
  const value = readData<unknown>('cloudMarks', {});
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as CloudMarks) : {};
}

export function saveCloudMarks(marks: CloudMarks): void {
  writeData('cloudMarks', marks);
}

/* ---------- "הפרופיל שלי" (per user, synced) ---------- */

export function loadProfile(): KidProfile {
  return normalizeProfile(readData<unknown>('profile', {}));
}

/** Saves the child's own change (stamped now) and sends it to the cloud. */
export function saveProfile(profile: KidProfile, now = new Date()): KidProfile {
  const next = normalizeProfile({ ...profile, updatedAt: now.toISOString() });
  writeData('profile', next);
  sync?.profileSaved(next);
  dataListeners.forEach((listener) => listener());
  return next;
}

/** The cloud copy arrived: kept only when it is newer than this device's (services/cloud.ts). true = it replaced it. */
export function receiveCloudProfile(value: unknown): boolean {
  const local = loadProfile();
  const cloud = normalizeProfile(value);
  if (newerProfile(local, cloud) !== cloud) return false;
  writeData('profile', cloud);
  dataListeners.forEach((listener) => listener());
  return true;
}

/** The account was deleted: this device forgets the profile too (nothing is sent to the cloud). */
export function clearProfile(): void {
  writeData('profile', {});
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
