import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Hero } from '../types/hero';

/* A tiny stand-in for the Supabase client: rows per table, and a log of what each read asked for. */
const db = vi.hoisted(() => ({
  rows: { heroes: [] as Record<string, unknown>[], stories: [] as Record<string, unknown>[], coloring_pages: [] as Record<string, unknown>[] },
  reads: [] as string[],
}));
vi.mock('./auth', async (original) => ({
  ...(await original<typeof import('./auth')>()),
  supabase: () => ({
    from: (table: keyof typeof db.rows) => ({
      select: (columns: string) => {
        db.reads.push(`${table}:${columns}`);
        const result = Promise.resolve({ data: db.rows[table].map((row) => ({ ...row })), error: null });
        return Object.assign(result, { order: () => result });
      },
      upsert: () => Promise.resolve({ error: null }),
      delete: () => ({ eq: () => Promise.resolve({ error: null }) }),
    }),
  }),
}));

const { CLOUD_CHECK_GAP_MS, closeUserData, openUserData, refreshFromCloud, watchCloud } = await import('./cloud');
const { loadHeroes } = await import('./storage');

const hero = (id: string) => ({ id, name: id, imageUrl: 'data:image/svg+xml,x', animals: [] }) as unknown as Hero;
const heroRow = (id: string, at: string) => ({ id, updated_at: at, data: hero(id) });
/** Full downloads (with the pictures) so far. */
const fullReads = () => db.reads.filter((r) => r.startsWith('heroes:') && r.includes('data')).length;

describe('cloud copy – news when the app comes back to the screen', () => {
  beforeEach(() => {
    db.rows = { heroes: [heroRow('lion', '2026-12-12T10:00:00Z')], stories: [], coloring_pages: [] };
    db.reads = [];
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
    await (await openUserData('kid')).cloud;
    db.rows.heroes = [heroRow('eagle', '2026-12-12T11:00:00Z'), ...db.rows.heroes];
    expect(await refreshFromCloud('kid')).toBe(true);
    expect(fullReads()).toBe(2);
    expect(loadHeroes().map((h) => h.id)).toEqual(['eagle', 'lion']);
  });

  it('looks when the app comes back to the screen – at most once in a while', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    await (await openUserData('kid')).cloud;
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
