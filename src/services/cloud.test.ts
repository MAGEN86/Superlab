import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Hero, Story } from '../types/hero';

/* A tiny stand-in for the Supabase client: rows per table, and a log of what each read asked for. */
const db = vi.hoisted(() => ({
  rows: {
    heroes: [] as Record<string, unknown>[],
    stories: [] as Record<string, unknown>[],
    coloring_pages: [] as Record<string, unknown>[],
  },
  reads: [] as string[],
  /** Downloads of these ids fail (a database error). */
  failing: new Set<string>(),
  /** No internet: nothing can be written. */
  offline: false,
}));
vi.mock('./auth', async (original) => ({
  ...(await original<typeof import('./auth')>()),
  supabase: () => ({
    from: (table: keyof typeof db.rows) => ({
      select: (columns: string) => {
        db.reads.push(`${table}:${columns}`);
        const result = Promise.resolve({
          data: db.rows[table].map((row) => ({ ...row })),
          error: null,
        });
        return Object.assign(result, {
          order: () => result,
          in: (column: string, ids: string[]) => {
            db.reads.push(`${table}:${columns}:${ids.join(',')}`);
            if (ids.some((id) => db.failing.has(id)))
              return Promise.resolve({
                data: null,
                error: { message: 'timeout' },
              });
            return Promise.resolve({
              data: db.rows[table].filter((row) => ids.includes(row[column] as string)).map((row) => ({ ...row })),
              error: null,
            });
          },
        });
      },
      upsert: (row: Record<string, unknown>) => {
        if (db.offline) return Promise.resolve({ error: { message: 'Failed to fetch' } });
        const same = (r: Record<string, unknown>) => (table === 'coloring_pages' ? r.hero_id === row.hero_id : r.id === row.id);
        db.rows[table] = [{ ...row }, ...db.rows[table].filter((r) => !same(r))];
        return Promise.resolve({ error: null });
      },
      delete: () => ({
        eq: (column: string, value: string) => {
          if (db.offline) return Promise.resolve({ error: { message: 'Failed to fetch' } });
          db.rows[table] = db.rows[table].filter((r) => r[column] !== value);
          return Promise.resolve({ error: null });
        },
      }),
    }),
  }),
}));

const { CLOUD_CHECK_GAP_MS, RETRY_FIRST_MS, closeUserData, openUserData, refreshFromCloud, sendUnsynced, watchCloud } = await import('./cloud');
const { deleteHero, loadAllColoring, loadHeroes, loadStories, loadUnsynced, saveColoring, saveHero, saveStory } = await import('./storage');

const hero = (id: string) =>
  ({
    id,
    name: id,
    imageUrl: 'data:image/svg+xml,x',
    animals: [],
  }) as unknown as Hero;
const heroRow = (id: string, at: string) => ({
  id,
  updated_at: at,
  data: hero(id),
});
const storyRow = (id: string, at: string) => ({
  id,
  hero_id: 'lion',
  updated_at: at,
  data: { id, heroId: 'lion', title: id, pages: [] },
});
/** Hero downloads (with the pictures) so far. */
const fullReads = () => db.reads.filter((r) => r.startsWith('heroes:id, updated_at, data:')).length;
/** Ids downloaded with their pictures, per table. */
const downloaded = (table: string) =>
  db.reads.filter((r) => r.startsWith(`${table}:`) && r.includes(', data:')).flatMap((r) => r.split(':').at(-1)!.split(','));

describe('cloud copy – news when the app comes back to the screen', () => {
  beforeEach(() => {
    db.rows = {
      heroes: [heroRow('lion', '2026-12-12T10:00:00Z')],
      stories: [],
      coloring_pages: [],
    };
    db.reads = [];
    db.failing.clear();
  });
  afterEach(() => {
    closeUserData();
    vi.useRealTimers();
  });

  it('nothing new → only a light look (no pictures downloaded again)', async () => {
    const { cloud } = await openUserData('kid');
    expect(await cloud).toBe(true);
    expect(loadHeroes().map((h) => h.id)).toEqual(['lion']);
    expect(await refreshFromCloud('kid')).toBe(false);
    expect(fullReads()).toBe(1);
    expect(db.reads.at(-3)).toBe('heroes:id, updated_at');
  });

  it('a hero made on another device → the whole copy comes in and the hero is on this device', async () => {
    await (
      await openUserData('kid')
    ).cloud;
    db.rows.heroes = [heroRow('eagle', '2026-12-12T11:00:00Z'), ...db.rows.heroes];
    expect(await refreshFromCloud('kid')).toBe(true);
    expect(fullReads()).toBe(2);
    expect(downloaded('heroes')).toEqual(['lion', 'eagle']); // only the new hero – the lion is already here
    expect(loadHeroes().map((h) => h.id)).toEqual(['eagle', 'lion']);
  });

  it('books come a few at a time, and opening the app again downloads nothing that is already here', async () => {
    db.rows.stories = ['b1', 'b2', 'b3', 'b4', 'b5'].map((id) => storyRow(id, '2026-12-12T10:00:00Z'));
    expect(await (await openUserData('kid')).cloud).toBe(true);
    expect(loadStories().map((st) => st.id)).toEqual(['b1', 'b2', 'b3', 'b4', 'b5']);
    expect(db.reads.filter((r) => r.startsWith('stories:id, updated_at, data:'))).toHaveLength(3); // 2 + 2 + 1
    closeUserData();
    db.reads = [];
    expect(await (await openUserData('kid')).cloud).toBe(true);
    expect(downloaded('stories')).toEqual([]);
    expect(downloaded('heroes')).toEqual([]);
    expect(loadStories()).toHaveLength(5);
  });

  it('a book that fails to download is tried again next time, the others are kept', async () => {
    db.rows.stories = ['b1', 'b2', 'b3'].map((id) => storyRow(id, '2026-12-12T10:00:00Z'));
    db.failing.add('b3');
    expect(await (await openUserData('kid')).cloud).toBe(false);
    expect(loadStories().map((st) => st.id)).toEqual(['b1', 'b2']);
    db.failing.clear();
    db.reads = [];
    expect(await refreshFromCloud('kid')).toBe(true);
    expect(downloaded('stories')).toEqual(['b3']);
    expect(loadStories().map((st) => st.id)).toEqual(['b1', 'b2', 'b3']);
  });

  it('a book changed on another device is downloaded again', async () => {
    db.rows.stories = [storyRow('b1', '2026-12-12T10:00:00Z'), storyRow('b2', '2026-12-12T10:00:00Z')];
    await (
      await openUserData('kid')
    ).cloud;
    db.rows.stories[1] = {
      ...storyRow('b2', '2026-12-13T10:00:00Z'),
      data: { id: 'b2', heroId: 'lion', title: 'new', pages: [] },
    };
    db.reads = [];
    expect(await refreshFromCloud('kid')).toBe(true);
    expect(downloaded('stories')).toEqual(['b2']);
    expect(loadStories().find((st) => st.id === 'b2')?.title).toBe('new');
  });

  it('looks when the app comes back to the screen – at most once in a while', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    await (
      await openUserData('kid')
    ).cloud;
    db.reads = []; // (the start itself also begins with the light list)
    const stop = watchCloud('kid');
    const lightReads = () => db.reads.filter((r) => r === 'heroes:id, updated_at').length;
    document.dispatchEvent(new Event('visibilitychange'));
    expect(lightReads()).toBe(0); // just opened – the cloud copy is fresh
    vi.setSystemTime(Date.now() + CLOUD_CHECK_GAP_MS + 1);
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.waitFor(() => expect(lightReads()).toBe(1));
    window.dispatchEvent(new Event('focus')); // right after – not again
    expect(lightReads()).toBe(1);
    stop();
  });
});

describe('a change that did not reach the cloud is never lost', () => {
  const ids = (list: { id: string }[]) => list.map((x) => x.id);
  const cloudIds = (table: keyof typeof db.rows) => db.rows[table].map((r) => r.id);
  const open = async () => (await openUserData('kid')).cloud;
  const book = { id: 'b1', heroId: 'new', title: 'b1', pages: [] } as unknown as Story;

  beforeEach(async () => {
    localStorage.clear();
    db.rows = { heroes: [heroRow('lion', '2026-12-12T10:00:00Z')], stories: [], coloring_pages: [] };
    db.failing.clear();
    db.offline = false;
    await open();
  });
  afterEach(() => {
    closeUserData();
    vi.useRealTimers();
  });

  it('a hero, book and coloring page saved offline stay on the device and are sent on the next start', async () => {
    db.offline = true;
    saveHero(hero('new'));
    saveStory(book);
    saveColoring('new', 1, 'data:image/png;base64,A');
    await vi.waitFor(() => expect(Object.keys(loadUnsynced())).toEqual(['h:new', 's:b1', 'c:new']));
    closeUserData();
    await open(); // still offline for writing: the cloud copy without them arrives
    expect(ids(loadHeroes())).toEqual(['new', 'lion']);
    expect(ids(loadStories())).toEqual(['b1']);
    expect(loadAllColoring()).toEqual({ 'new|1': 'data:image/png;base64,A' });
    closeUserData();
    db.offline = false;
    await open();
    await vi.waitFor(() => expect(loadUnsynced()).toEqual({}));
    expect(cloudIds('heroes')).toEqual(['new', 'lion']);
    expect(cloudIds('stories')).toEqual(['b1']);
    expect(db.rows.coloring_pages).toHaveLength(1);
  });

  it('a hero deleted offline does not come back, and is deleted in the cloud later', async () => {
    db.offline = true;
    deleteHero('lion');
    closeUserData();
    await open();
    expect(loadHeroes()).toEqual([]);
    await new Promise((done) => setTimeout(done, 5)); // the start's own (failed) try is over
    db.offline = false;
    await sendUnsynced('kid');
    expect(db.rows.heroes).toEqual([]);
    expect(loadUnsynced()).toEqual({});
  });

  it('a hero the cloud has, deleted on another device, still goes away here', async () => {
    saveHero(hero('new'));
    await vi.waitFor(() => expect(loadUnsynced()).toEqual({}));
    db.rows.heroes = db.rows.heroes.filter((r) => r.id !== 'new');
    closeUserData();
    await open();
    expect(ids(loadHeroes())).toEqual(['lion']);
  });

  it('is sent again by itself while the app stays open', async () => {
    vi.useFakeTimers();
    db.offline = true;
    saveHero(hero('new'));
    await vi.advanceTimersByTimeAsync(10);
    expect(cloudIds('heroes')).toEqual(['lion']);
    db.offline = false;
    await vi.advanceTimersByTimeAsync(RETRY_FIRST_MS);
    expect(cloudIds('heroes')).toEqual(['new', 'lion']);
    expect(loadUnsynced()).toEqual({});
  });

  it('one user’s unsent hero is never sent to another account', async () => {
    db.offline = true;
    saveHero(hero('new'));
    closeUserData();
    db.offline = false;
    await (await openUserData('other')).cloud;
    await sendUnsynced('other');
    expect(cloudIds('heroes')).toEqual(['lion']);
  });
});
