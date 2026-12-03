import type { Hero, Story } from '../types/hero';
import { currentAccessToken, LAB_API, signOut, supabase } from './auth';
import { flushStorage, hydrateStorage, replaceLocalData, setStorageScope, setSyncHandler, type SyncHandler } from './storage';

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

/**
 * Signs the local storage into this user: loads their cloud data into the local copy and starts syncing.
 * Returns false when the cloud could not be read (the local copy of this user is used meanwhile).
 */
export async function openUserData(userId: string): Promise<boolean> {
  const sb = supabase();
  setStorageScope(userId);
  await hydrateStorage(); // this user's copy on this device first (works offline too)
  if (!sb) return false;
  const [heroes, stories, coloring] = await Promise.all([
    sb.from('heroes').select('data').order('updated_at', { ascending: false }),
    sb.from('stories').select('data').order('updated_at', { ascending: false }),
    sb.from('coloring_pages').select('hero_id, variant, url'),
  ]);
  setSyncHandler(cloudSyncHandler());
  if (heroes.error || stories.error || coloring.error) return false;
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
}

/** Signed out: stop syncing and leave the user's scope. */
export function closeUserData(): void {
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
