import type { Hero, Story } from '../types/hero';
import { currentAccessToken, LAB_API, signOut, supabase } from './auth';
import {
  clearProfile,
  endCloudPull,
  flushStorage,
  hasLocalData,
  hydrateStorage,
  loadAllColoring,
  loadCloudMarks,
  loadHeroes,
  loadProfile,
  loadStories,
  receiveCloudProfile,
  replaceLocalData,
  saveCloudMarks,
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
      void sb
        .from('stories')
        .upsert({
          id: story.id,
          hero_id: story.heroId,
          data: story,
          updated_at: now(),
        })
        .then(warn('save story')),
    storyDeleted: (id) => void sb.from('stories').delete().eq('id', id).then(warn('delete story')),
    coloringSaved: (heroId, variant, url) =>
      void sb.from('coloring_pages').upsert({ hero_id: heroId, variant, url, updated_at: now() }).then(warn('save coloring')),
    // (no table yet on an older database → only a console warning; the device copy keeps working)
    profileSaved: (profile) => void sb.from('lab_profiles').upsert({ user_id: storageScope(), data: profile, updated_at: profile.updatedAt ?? now() }).then(warn('save profile')),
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
    heroes
      .map((r) => `${r.id}@${r.updated_at}`)
      .sort()
      .join(','),
    stories
      .map((r) => `${r.id}@${r.updated_at}`)
      .sort()
      .join(','),
    coloring
      .map((r) => `${r.hero_id}|${r.variant}@${r.updated_at}`)
      .sort()
      .join(','),
  ].join(';');

/** The signature of the cloud copy last brought to this device ('' = none yet). */
let lastSignature = '';
/** The download under way, and whose it is (another account's download is never reused). */
let pulling: { userId: string; done: Promise<boolean> } | null = null;

/** Rows per download: a book is up to ~4 MB of pictures, so a few at a time stays far below the database's time limit. */
export const STORY_BATCH = 2;
export const HERO_BATCH = 10;
const COLORING_BATCH = 6;

const chunks = <T>(list: T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size));

/** Downloads the given rows (with their pictures) a few at a time, two requests at once. Rows that fail stay out. */
async function fetchRows<T>(
  ids: string[],
  size: number,
  read: (batch: string[]) => PromiseLike<{ data: unknown; error: unknown }>,
): Promise<{ rows: T[]; failed: boolean }> {
  const batches = chunks(ids, size);
  const rows: T[] = [];
  let failed = false;
  for (let i = 0; i < batches.length; i += 2) {
    const results = await Promise.all(batches.slice(i, i + 2).map((batch) => read(batch)));
    for (const res of results) {
      if (res.error || !Array.isArray(res.data)) failed = true;
      else rows.push(...(res.data as T[]));
    }
  }
  return { rows, failed };
}

/**
 * Brings the cloud copy into the device copy, keeping what was saved here meanwhile. A light list first (ids + times, no
 * pictures); then only the rows this device does not have in that version are downloaded, a few at a time. Downloading
 * everything at once (a busy owner's 19 books ≈ 19 MB) ran into the database's time limit on every start and slowed
 * every other call (the admin page waited seconds behind it).
 */
function pullCloud(sb: Supabase, userId: string): Promise<boolean> {
  if (pulling?.userId === userId) return pulling.done;
  startCloudPull();
  const done = (async () => {
    try {
      await Promise.resolve(); // `pulling` is set before anything here can finish (even a throw right away)
      const [heroList, storyList, coloringList] = await Promise.all([
        sb.from('heroes').select('id, updated_at').order('updated_at', { ascending: false }),
        sb.from('stories').select('id, updated_at').order('updated_at', { ascending: false }),
        sb.from('coloring_pages').select('hero_id, variant, updated_at'),
      ]);
      if (storageScope() !== userId) return false; // signed out (or another account) meanwhile – never mix accounts
      if (heroList.error || storyList.error || coloringList.error) {
        endCloudPull();
        return false;
      }
      const heroRows = (heroList.data ?? []) as Row[];
      const storyRows = (storyList.data ?? []) as Row[];
      const coloringRows = (coloringList.data ?? []) as Row[];

      // What this device already has, and in which cloud version.
      const marks = loadCloudMarks();
      const localHeroes = new Map(loadHeroes().map((h) => [h.id, h]));
      const localStories = new Map(loadStories().map((st) => [st.id, st]));
      const localColoring = loadAllColoring();
      const cKey = (r: Row) => `${r.hero_id}|${r.variant}`;
      const have = (mark: string, r: Row, local: boolean) => local && marks[mark] === r.updated_at;
      const heroIds = heroRows.filter((r) => !have(`h:${r.id}`, r, localHeroes.has(r.id!))).map((r) => r.id!);
      const storyIds = storyRows.filter((r) => !have(`s:${r.id}`, r, localStories.has(r.id!))).map((r) => r.id!);
      const coloringHeroes = [...new Set(coloringRows.filter((r) => !have(`c:${cKey(r)}`, r, cKey(r) in localColoring)).map((r) => r.hero_id!))];

      const [heroes, stories, coloring] = await Promise.all([
        fetchRows<Row & { data: Hero }>(heroIds, HERO_BATCH, (batch) => sb.from('heroes').select('id, updated_at, data').in('id', batch)),
        fetchRows<Row & { data: Story }>(storyIds, STORY_BATCH, (batch) => sb.from('stories').select('id, updated_at, data').in('id', batch)),
        fetchRows<Row & { url: string }>(coloringHeroes, COLORING_BATCH, (batch) =>
          sb.from('coloring_pages').select('hero_id, variant, url, updated_at').in('hero_id', batch),
        ),
      ]);
      if (storageScope() !== userId) return false;

      // The new copy: every cloud row – downloaded now, or the one already here. A row that could not be downloaded
      // keeps this device's older version (if any) and is tried again next time (its mark is not updated).
      const nextMarks: Record<string, string> = {};
      /** Each cloud row: the version downloaded now, else the one already on this device (dropped when there is none). */
      function merge<T>(
        rows: Row[],
        mark: (r: Row) => string,
        fresh: Map<string, { updated_at?: string; value: T }>,
        local: (r: Row) => T | undefined,
      ): T[] {
        return rows.flatMap((r) => {
          const got = fresh.get(mark(r));
          if (got) {
            if (got.updated_at) nextMarks[mark(r)] = got.updated_at;
            return [got.value];
          }
          const old = local(r);
          if (old === undefined) return [];
          if (marks[mark(r)] === r.updated_at) nextMarks[mark(r)] = r.updated_at!;
          return [old];
        });
      }
      const heroData = merge(
        heroRows,
        (r) => `h:${r.id}`,
        new Map(heroes.rows.map((r) => [`h:${r.id}`, { updated_at: r.updated_at, value: r.data }])),
        (r) => localHeroes.get(r.id!),
      );
      const storyData = merge(
        storyRows,
        (r) => `s:${r.id}`,
        new Map(stories.rows.map((r) => [`s:${r.id}`, { updated_at: r.updated_at, value: r.data }])),
        (r) => localStories.get(r.id!),
      );
      const coloringData = merge<[string, string]>(
        coloringRows,
        (r) => `c:${cKey(r)}`,
        new Map(
          coloring.rows.map((r) => [
            `c:${cKey(r)}`,
            {
              updated_at: r.updated_at,
              value: [cKey(r), r.url] as [string, string],
            },
          ]),
        ),
        (r) => (cKey(r) in localColoring ? [cKey(r), localColoring[cKey(r)]] : undefined),
      );
      replaceLocalData({
        heroes: heroData,
        stories: storyData,
        coloring: Object.fromEntries(coloringData),
      });
      saveCloudMarks(nextMarks);
      if (heroes.failed || stories.failed || coloring.failed) return false; // the rest comes on the next look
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
 * "הפרופיל שלי" from the cloud (one tiny row): kept when it is newer than this device's copy. A profile changed only on
 * this device (e.g. offline, or made before the table existed) is sent up instead. Never throws.
 */
export async function pullProfile(userId: string): Promise<void> {
  const sb = supabase();
  if (!sb) return;
  try {
    const { data, error } = await sb.from('lab_profiles').select('data').maybeSingle();
    if (error || storageScope() !== userId) return;
    const cloud = (data as { data?: unknown } | null)?.data;
    if (!receiveCloudProfile(cloud ?? {})) {
      const local = loadProfile();
      const cloudTime = (cloud as { updatedAt?: unknown } | undefined)?.updatedAt;
      if (local.updatedAt && local.updatedAt !== cloudTime) cloudSyncHandler().profileSaved(local);
    }
  } catch {
    // offline – the device copy stays; the next look tries again
  }
}

/**
 * Signs the local storage into this user: their copy on this device first (works offline too), then the cloud copy
 * in the background – it replaces the device copy, keeping what the child saved meanwhile (storage.ts startCloudPull),
 * and the screen re-reads it (subscribeLocalData). Every local change is pushed to the cloud from the start.
 * Only rows that changed since this device last saw them are downloaded (see pullCloud).
 */
export async function openUserData(userId: string): Promise<OpenedUserData> {
  const sb = supabase();
  setStorageScope(userId);
  lastSignature = '';
  await hydrateStorage();
  const local = hasLocalData();
  if (!sb) return { local, cloud: Promise.resolve(false) };
  setSyncHandler(cloudSyncHandler());
  void pullProfile(userId);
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
  void pullProfile(userId);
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
    const res = await fetch(`${LAB_API}?action=delete-account`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${currentAccessToken()}` },
    });
    if (!res.ok) return false;
  } catch {
    return false;
  }
  setSyncHandler(null); // the cloud copy is already gone – don't push the wipe
  replaceLocalData({ heroes: [], stories: [], coloring: {} });
  clearProfile();
  await flushStorage();
  closeUserData();
  await signOut();
  return true;
}
