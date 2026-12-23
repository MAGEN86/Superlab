import type { Hero, Story } from '../types/hero';
import { currentAccessToken, LAB_API, signOut, supabase } from './auth';
import {
  clearProfile,
  clearUnsynced,
  coloringOf,
  confirmSynced,
  endCloudPull,
  flushStorage,
  getHero,
  hasLocalData,
  hydrateStorage,
  loadAllColoring,
  loadCloudMarks,
  loadHeroes,
  loadProfile,
  loadStories,
  loadUnsynced,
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
 * On sign-in the cloud data replaces the local copy – except changes the cloud has not confirmed yet, which are kept and
 * sent again (`sendUnsynced`); afterwards every local change is pushed in the background. Row Level Security makes sure a user only ever touches their own rows (and only once approved).
 */

const warn = (what: string) => (result: { error: unknown }) => {
  if (result.error) console.warn(`cloud: ${what} failed`, result.error);
};

/* ---------- Sending changes up ---------- */

/** After a failed upload: tried again after this long, then twice as long each time, up to RETRY_MAX_MS. */
export const RETRY_FIRST_MS = 30_000;
const RETRY_MAX_MS = 10 * 60_000;
let retryDelay = RETRY_FIRST_MS;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
/** Changes on their way right now ("<key>@<token>") – never sent twice at once. */
const sending = new Set<string>();

function stopRetry(): void {
  if (retryTimer !== null) clearTimeout(retryTimer);
  retryTimer = null;
}

function retryLater(userId: string): void {
  if (retryTimer !== null) return;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    void sendUnsynced(userId);
  }, retryDelay);
  retryDelay = Math.min(retryDelay * 2, RETRY_MAX_MS);
}

type Write = PromiseLike<{ error: unknown }>;

/**
 * Sends one noted change (storage.ts `unsynced`). Only when the cloud took it is it crossed off; otherwise it stays
 * noted on this device – the item is kept when the cloud copy arrives – and is sent again later. Never throws.
 */
async function send(key: string, what: string, writes: () => Write[]): Promise<void> {
  const userId = storageScope();
  const change = loadUnsynced()[key];
  if (!change) return;
  const id = `${key}@${change.token}`;
  if (sending.has(id)) return;
  sending.add(id);
  let error: unknown;
  try {
    error = (await Promise.all(writes())).find((r) => r.error)?.error ?? null;
  } catch (e) {
    error = e ?? new Error('failed');
  } finally {
    sending.delete(id);
  }
  if (storageScope() !== userId) return; // signed out meanwhile – it stays noted for this user's next visit
  if (error) {
    console.warn(`cloud: ${what} failed`, error);
    retryLater(userId);
    return;
  }
  confirmSynced(key, change.token);
  retryDelay = RETRY_FIRST_MS;
}

/** Sends again everything the cloud has not confirmed, one at a time (a book is a few MB), oldest first. */
export async function sendUnsynced(userId: string): Promise<void> {
  const sb = supabase();
  if (!sb) return;
  for (const [key, { op, token }] of Object.entries(loadUnsynced())) {
    if (storageScope() !== userId) return;
    if (loadUnsynced()[key]?.token !== token) continue; // changed or sent meanwhile
    const id = key.slice(2);
    if (key.startsWith('h:')) {
      const hero = getHero(id);
      if (op === 'delete') await sendHeroDeleted(sb, id);
      else if (hero) await sendHero(sb, hero);
      else confirmSynced(key, token);
    } else if (key.startsWith('s:')) {
      const story = loadStories().find((s) => s.id === id);
      if (op === 'delete') await sendStoryDeleted(sb, id);
      else if (story) await sendStory(sb, story);
      else confirmSynced(key, token);
    } else {
      const page = coloringOf(id);
      if (page) await sendColoring(sb, id, page.variant, page.url);
      else confirmSynced(key, token);
    }
  }
}

const now = () => new Date().toISOString();
const sendHero = (sb: Supabase, hero: Hero) =>
  send(`h:${hero.id}`, 'save hero', () => [sb.from('heroes').upsert({ id: hero.id, data: hero, updated_at: now() })]);
const sendHeroDeleted = (sb: Supabase, id: string) =>
  send(`h:${id}`, 'delete hero', () => [
    sb.from('heroes').delete().eq('id', id),
    sb.from('stories').delete().eq('hero_id', id),
    sb.from('coloring_pages').delete().eq('hero_id', id),
  ]);
const sendStory = (sb: Supabase, story: Story) =>
  send(`s:${story.id}`, 'save story', () => [sb.from('stories').upsert({ id: story.id, hero_id: story.heroId, data: story, updated_at: now() })]);
const sendStoryDeleted = (sb: Supabase, id: string) => send(`s:${id}`, 'delete story', () => [sb.from('stories').delete().eq('id', id)]);
const sendColoring = (sb: Supabase, heroId: string, variant: number, url: string) =>
  send(`c:${heroId}`, 'save coloring', () => [sb.from('coloring_pages').upsert({ hero_id: heroId, variant, url, updated_at: now() })]);

/** Pushes local changes to the cloud in the background; what fails is sent again later (see `send`). */
export function cloudSyncHandler(): SyncHandler {
  const sb = supabase();
  if (!sb) throw new Error('accounts are not configured');
  return {
    heroSaved: (hero) => void sendHero(sb, hero),
    heroDeleted: (id) => void sendHeroDeleted(sb, id),
    storySaved: (story) => void sendStory(sb, story),
    storyDeleted: (id) => void sendStoryDeleted(sb, id),
    coloringSaved: (heroId, variant, url) => void sendColoring(sb, heroId, variant, url),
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
  const cloud = pullCloud(sb, userId);
  void cloud.then(() => sendUnsynced(userId)); // what did not reach the cloud last time
  return { local, cloud };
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
    void refreshFromCloud(userId).then(() => sendUnsynced(userId));
  };
  const online = () => void sendUnsynced(userId); // the internet is back
  window.addEventListener('online', online);
  document.addEventListener('visibilitychange', check);
  window.addEventListener('focus', check);
  return () => {
    window.removeEventListener('online', online);
    document.removeEventListener('visibilitychange', check);
    window.removeEventListener('focus', check);
  };
}

/** Signed out: stop syncing and leave the user's scope. */
export function closeUserData(): void {
  stopRetry();
  retryDelay = RETRY_FIRST_MS;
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
  stopRetry();
  endCloudPull(); // nothing noted here may survive the wipe
  clearUnsynced();
  replaceLocalData({ heroes: [], stories: [], coloring: {} });
  clearProfile();
  await flushStorage();
  closeUserData();
  await signOut();
  return true;
}
