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

/**
 * Signs the local storage into this user: their copy on this device first (works offline too), then the cloud copy
 * in the background – it replaces the device copy, keeping what the child saved meanwhile (storage.ts startCloudPull),
 * and the screen re-reads it (subscribeLocalData). Every local change is pushed to the cloud from the start.
 * Downloading every picture of every hero and book took seconds – the lab no longer waits for it.
 */
export async function openUserData(userId: string): Promise<OpenedUserData> {
  const sb = supabase();
  setStorageScope(userId);
  await hydrateStorage();
  const local = hasLocalData();
  if (!sb) return { local, cloud: Promise.resolve(false) };
  setSyncHandler(cloudSyncHandler());
  startCloudPull();
  const cloud = (async () => {
    try {
      const [heroes, stories, coloring] = await Promise.all([
        sb.from('heroes').select('data').order('updated_at', { ascending: false }),
        sb.from('stories').select('data').order('updated_at', { ascending: false }),
        sb.from('coloring_pages').select('hero_id, variant, url'),
      ]);
      if (storageScope() !== userId) return false; // signed out (or another account) meanwhile – never mix accounts
      if (heroes.error || stories.error || coloring.error) {
        endCloudPull();
        return false;
      }
      replaceLocalData({
        heroes: (heroes.data ?? []).map((r) => (r as { data: Hero }).data),
        stories: (stories.data ?? []).map((r) => (r as { data: Story }).data),
        coloring: Object.fromEntries(
          (coloring.data ?? []).map((r) => {
            const row = r as { hero_id: string; variant: number; url: string };
            return [`${row.hero_id}|${row.variant}`, row.url];
          }),
        ),
      });
      return true;
    } catch {
      endCloudPull();
      return false;
    }
  })();
  return { local, cloud };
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
