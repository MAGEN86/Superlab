import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Hero } from '../types/hero';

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
      upsert: () => Promise.resolve({ error: null }),
      delete: () => ({ eq: () => Promise.resolve({ error: null }) }),
    }),
  }),
}));

const { CLOUD_CHECK_GAP_MS, closeUserData, openUserData, refreshFromCloud, watchCloud } = await import('./cloud');
const { loadHeroes, loadStories } = await import('./storage');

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
