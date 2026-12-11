import type { Hero, Story } from '../types/hero';
import { currentAccessToken, LAB_API, signOut, supabase } from './auth';
import {
  endCloudPull,
  flushStorage,
  hasLocalData,
  hydrateStorage,
  replaceLocalData,
  setStorageScope,
  setSyncHandler,
  startCloudPull,
  storageScope,
  type SyncHandler,
} from './storage';

/**
 * Cloud copy of each user's heroes, books and coloring pages (Supabase tables, see supabase/schema.sql).
 * On sign-in the cloud data replaces the local copy; afterwards every local change is pushed in the
 * background. Row Level Security makes sure a user only ever touches their own rows (and only once approved).
 */

const warn = (what: string) => (result: { error: unknown }) => {
  if (result.error) console.warn(`cloud: ${what} failed`, result.error);
};

/** Pushes local changes to the cloud (fire-and-forget; the local copy keeps working offline). */
export function cloudSyncHandler(): SyncHandler {
  const sb = supabase();
  if (!sb) throw new Error('accounts are not configured');
  const now = () => new Date().toISOString();
  return {
    heroSaved: (hero) => void sb.from('heroes').upsert({ id: hero.id, data: hero, updated_at: now() }).then(warn('save hero')),
    heroDeleted: (id) => {
      void sb.from('heroes').delete().eq('id', id).then(warn('delete hero'));
      void sb.from('stories').delete().eq('hero_id', id).then(warn('delete hero stories'));
      void sb.from('coloring_pages').delete().eq('hero_id', id).then(warn('delete coloring'));
    },
    storySaved: (story) =>
      void sb.from('stories').upsert({ id: story.id, hero_id: story.heroId, data: story, updated_at: now() }).then(warn('save story')),
    storyDeleted: (id) => void sb.from('stories').delete().eq('id', id).then(warn('delete story')),
    coloringSaved: (heroId, variant, url) =>
      void sb.from('coloring_pages').upsert({ hero_id: heroId, variant, url, updated_at: now() }).then(warn('save coloring')),
  };
}

export interface OpenedUserData {
  /** This user had a copy on this device: the lab can open with it right away. */
  local: boolean;
  /** The cloud copy is in (true) or could not be read (false – the device copy is used meanwhile). */
  cloud: Promise<boolean>;
}

type Supabase = NonNullable<ReturnType<typeof supabase>>;
interface Row {
  id?: string;
  hero_id?: string;
  variant?: number;
  updated_at?: string;
}

/** What is in the cloud, without the pictures: every row's id + last change. Equal signatures = nothing new. */
const signatureOf = (heroes: Row[], stories: Row[], coloring: Row[]) =>
  [
    heroes.map((r) => `${r.id}@${r.updated_at}`).sort().join(','),
    stories.map((r) => `${r.id}@${r.updated_at}`).sort().join(','),
    coloring.map((r) => `${r.hero_id}|${r.variant}@${r.updated_at}`).sort().join(','),
  ].join(';');

/** The signature of the cloud copy last brought to this device ('' = none yet). */
let lastSignature = '';
/** The download under way, and whose it is (another account's download is never reused). */
let pulling: { userId: string; done: Promise<boolean> } | null = null;

/** Brings the whole cloud copy (with every picture) into the device copy, keeping what was saved here meanwhile. */
function pullCloud(sb: Supabase, userId: string): Promise<boolean> {
  if (pulling?.userId === userId) return pulling.done;
  startCloudPull();
  const done = (async () => {
    try {
      await Promise.resolve(); // `pulling` is set before anything here can finish (even a throw right away)
      const [heroes, stories, coloring] = await Promise.all([
        sb.from('heroes').select('id, updated_at, data').order('updated_at', { ascending: false }),
        sb.from('stories').select('id, updated_at, data').order('updated_at', { ascending: false }),
        sb.from('coloring_pages').select('hero_id, variant, url, updated_at'),
      ]);
      if (storageScope() !== userId) return false; // signed out (or another account) meanwhile – never mix accounts
      if (heroes.error || stories.error || coloring.error) {
        endCloudPull();
        return false;
      }
      const heroRows = (heroes.data ?? []) as (Row & { data: Hero })[];
      const storyRows = (stories.data ?? []) as (Row & { data: Story })[];
      const coloringRows = (coloring.data ?? []) as (Row & { url: string })[];
      replaceLocalData({
        heroes: heroRows.map((r) => r.data),
        stories: storyRows.map((r) => r.data),
        coloring: Object.fromEntries(coloringRows.map((r) => [`${r.hero_id}|${r.variant}`, r.url])),
      });
      lastSignature = signatureOf(heroRows, storyRows, coloringRows);
      return true;
    } catch {
      endCloudPull();
      return false;
    } finally {
      if (pulling?.userId === userId) pulling = null; // (a newer account's download stays)
    }
  })();
  pulling = { userId, done };
  return done;
}

/**
 * Signs the local storage into this user: their copy on this device first (works offline too), then the cloud copy
 * in the background – it replaces the device copy, keeping what the child saved meanwhile (storage.ts startCloudPull),
 * and the screen re-reads it (subscribeLocalData). Every local change is pushed to the cloud from the start.
 * Downloading every picture of every hero and book took seconds – the lab no longer waits for it.
 */
export async function openUserData(userId: string): Promise<OpenedUserData> {
  const sb = supabase();
  setStorageScope(userId);
  lastSignature = '';
  await hydrateStorage();
  const local = hasLocalData();
  if (!sb) return { local, cloud: Promise.resolve(false) };
  setSyncHandler(cloudSyncHandler());
  return { local, cloud: pullCloud(sb, userId) };
}

/**
 * Back on the screen (a phone app comes back from the background without starting again): anything new in the cloud –
 * a hero made on another device? A light look first (ids + times, no pictures); the whole copy only when it changed.
 * true = a new copy was brought in.
 */
export async function refreshFromCloud(userId: string): Promise<boolean> {
  const sb = supabase();
  if (!sb || pulling || storageScope() !== userId) return false; // a download is already under way
  try {
    const [heroes, stories, coloring] = await Promise.all([
      sb.from('heroes').select('id, updated_at'),
      sb.from('stories').select('id, updated_at'),
      sb.from('coloring_pages').select('hero_id, variant, updated_at'),
    ]);
    if (heroes.error || stories.error || coloring.error || storageScope() !== userId) return false;
    if (signatureOf(heroes.data ?? [], stories.data ?? [], coloring.data ?? []) === lastSignature) return false;
  } catch {
    return false;
  }
  return pullCloud(sb, userId);
}

/** How often (at most) coming back to the screen looks for news in the cloud. */
export const CLOUD_CHECK_GAP_MS = 20_000;

/** Looks for news in the cloud each time the lab comes back to the screen (at most every CLOUD_CHECK_GAP_MS). Returns stop. */
export function watchCloud(userId: string): () => void {
  let lastCheck = Date.now();
  const check = () => {
    if (document.visibilityState !== 'visible' || Date.now() - lastCheck < CLOUD_CHECK_GAP_MS) return;
    lastCheck = Date.now();
    void refreshFromCloud(userId);
  };
  document.addEventListener('visibilitychange', check);
  window.addEventListener('focus', check);
  return () => {
    document.removeEventListener('visibilitychange', check);
    window.removeEventListener('focus', check);
  };
}

/** Signed out: stop syncing and leave the user's scope. */
export function closeUserData(): void {
  endCloudPull();
  setSyncHandler(null);
  setStorageScope('');
}

/**
 * Deletes the signed-in user's account on the server (with every hero, book and coloring page), wipes this
 * device's copy and signs out. false = nothing was deleted (try again).
 */
export async function deleteMyAccount(): Promise<boolean> {
  try {
    const res = await fetch(`${LAB_API}?action=delete-account`, { method: 'POST', headers: { Authorization: `Bearer ${currentAccessToken()}` } });
    if (!res.ok) return false;
  } catch {
    return false;
  }
  setSyncHandler(null); // the cloud copy is already gone – don't push the wipe
  replaceLocalData({ heroes: [], stories: [], coloring: {} });
  await flushStorage();
  closeUserData();
  await signOut();
  return true;
}
