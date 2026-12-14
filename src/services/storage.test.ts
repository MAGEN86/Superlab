import { describe, expect, it, vi } from 'vitest';
import type { Hero, Story } from '../types/hero';
import { addStorySpeech, deleteHero, deleteStory, getHero, loadHeroes, loadSettings, loadStories, saveHero, saveSettings, saveStory, STORAGE_KEYS } from './storage';

const hero = (id: string, variant = 0): Hero => ({
  id,
  animals: [
    { id: 'parrot', nameHe: 'תוכי', nameEn: 'parrot', emoji: '🦜' },
    { id: 'deer', nameHe: 'אייל', nameEn: 'deer', emoji: '🦌' },
  ],
  fusionLayout: 'top-bottom',
  artStyle: 'comic',
  name: 'קיקי',
  powers: [],
  outfit: [],
  colors: [],
  description: '',
  stats: { strength: 3, speed: 3, wisdom: 3, humor: 3 },
  imageUrl: 'data:image/svg+xml,',
  characterBible: {
    visualSummary: '',
    costumeAndGear: '',
    artStyle: '',
    colorPalette: [],
    personality: '',
    negativePrompt: '',
  },
  variant,
  isMock: true,
  createdAt: '',
  updatedAt: '',
});

describe('storage', () => {
  it('returns an empty list when nothing is stored or data is corrupt', () => {
    expect(loadHeroes()).toEqual([]);
    localStorage.setItem(STORAGE_KEYS.heroes, '{not json');
    expect(loadHeroes()).toEqual([]);
  });

  it('saves, upserts and deletes heroes (newest first)', () => {
    saveHero(hero('a'));
    saveHero(hero('b'));
    expect(loadHeroes().map((h) => h.id)).toEqual(['b', 'a']);

    saveHero(hero('a', 2));
    expect(loadHeroes()).toHaveLength(2);
    expect(getHero('a')?.variant).toBe(2);

    deleteHero('a');
    expect(loadHeroes().map((h) => h.id)).toEqual(['b']);
  });

  it('deleting a hero also deletes its stories', () => {
    saveHero(hero('a'));
    const story = (id: string, heroId: string): Story => ({
      id,
      heroId,
      title: 'סיפור',
      settings: { arena: 'space', tone: 'funny', pageCount: 3 },
      pages: [],
      isMock: true,
      createdAt: '',
    });
    saveStory(story('s1', 'a'));
    saveStory(story('s2', 'b'));
    expect(loadStories('a')).toHaveLength(1);
    // A shared book is on both heroes' shelves; deleting the friend keeps it with its own hero.
    saveStory({ ...story('s3', 'b'), friend: { heroId: 'c', name: 'בובו' } });
    expect(loadStories('c').map((s) => s.id)).toEqual(['s3']);
    expect(loadStories('b').map((s) => s.id)).toEqual(['s3', 's2']);
    deleteHero('c');
    expect(loadStories('b')).toHaveLength(2);
    deleteStory('s3');
    deleteHero('a');
    expect(loadStories().map((s) => s.id)).toEqual(['s2']);
    // Read-aloud niqqud is kept on the user's own book only (the admin page shows other users' books).
    expect(addStorySpeech('s2', { 'שלום': 'שָׁלוֹם' })).toBe(true);
    expect(addStorySpeech('s2', { 'ים': 'יָם' })).toBe(true);
    expect(loadStories()[0].speech).toEqual({ 'שלום': 'שָׁלוֹם', 'ים': 'יָם' });
    expect(addStorySpeech('someone-elses', { 'שלום': 'שָׁלוֹם' })).toBe(false);
    expect(loadStories().map((s) => s.id)).toEqual(['s2']);
  });

  it('stores parent settings with defaults', () => {
    expect(loadSettings()).toEqual({ demoMode: false, sounds: true }); // no language until the user picks one
    saveSettings({ demoMode: true, sounds: true });
    expect(loadSettings().demoMode).toBe(true);
  });

  it('saving one setting keeps the others (the language is set apart from sound)', () => {
    saveSettings({ lang: 'en' });
    saveSettings({ sounds: false });
    expect(loadSettings()).toEqual({ demoMode: false, sounds: false, lang: 'en' });
  });

  it('reports a failed write instead of throwing (quota exceeded)', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    expect(saveHero(hero('z'))).toBe(false);
    spy.mockRestore();
  });
});

describe('coloring pages', () => {
  it('saves one AI line art per hero, replaces older variants, and deletes it with the hero', async () => {
    const { deleteHero, loadColoring, saveColoring } = await import('./storage');
    expect(loadColoring('h1', 0)).toBeNull();
    expect(saveColoring('h1', 0, 'data:image/png;base64,AAA')).toBe(true);
    saveColoring('h2', 0, 'data:image/png;base64,BBB');
    expect(loadColoring('h1', 0)).toBe('data:image/png;base64,AAA');
    saveColoring('h1', 1, 'data:image/png;base64,CCC'); // new picture of the same hero
    expect(loadColoring('h1', 0)).toBeNull();
    expect(loadColoring('h1', 1)).toBe('data:image/png;base64,CCC');
    deleteHero('h1');
    expect(loadColoring('h1', 1)).toBeNull();
    expect(loadColoring('h2', 0)).toBe('data:image/png;base64,BBB');
  });
});

describe('backup', () => {
  const hero = (id: string, name = id) => ({ id, name, imageUrl: 'data:image/svg+xml,x', animals: [] }) as unknown as import('../types/hero').Hero;
  const story = (id: string, heroId: string) => ({ id, heroId, pages: [] }) as unknown as import('../types/hero').Story;

  it('round-trips heroes, books and coloring pages, merging with what is already here', async () => {
    const { createBackup, restoreBackup, loadHeroes, loadStories, saveHero, saveStory, saveColoring, loadColoring } = await import('./storage');
    saveHero(hero('a'));
    saveStory(story('s1', 'a'));
    saveColoring('a', 0, 'data:image/png;base64,AAA');
    const text = JSON.stringify(createBackup(new Date('2026-01-01')));
    localStorage.clear();
    saveHero(hero('b')); // something already on the new device
    expect(restoreBackup(text)).toEqual({ ok: true, heroes: 1, stories: 1 });
    expect(loadHeroes().map((h) => h.id).sort()).toEqual(['a', 'b']);
    expect(loadStories().map((s) => s.id)).toEqual(['s1']);
    expect(loadColoring('a', 0)).toBe('data:image/png;base64,AAA');
  });

  it('rejects files that are not a backup and skips broken entries', async () => {
    const { restoreBackup, BACKUP_FORMAT, loadHeroes } = await import('./storage');
    expect(restoreBackup('not json')).toMatchObject({ ok: false, error: 'invalid' });
    expect(restoreBackup(JSON.stringify({ hello: 1 }))).toMatchObject({ ok: false, error: 'invalid' });
    const res = restoreBackup(JSON.stringify({ format: BACKUP_FORMAT, version: 1, heroes: [hero('ok'), { id: 5 }], stories: [story('x', 'missing')] }));
    expect(res).toEqual({ ok: true, heroes: 1, stories: 0 });
    expect(loadHeroes().map((h) => h.id)).toContain('ok');
  });
});

describe('accounts: per-user storage and cloud sync', () => {
  const hero = (id: string) => ({ id, name: id, imageUrl: 'data:image/svg+xml,x', animals: [] }) as unknown as import('../types/hero').Hero;

  it('keeps every user’s heroes apart and reports each change to the cloud', async () => {
    const { setStorageScope, setSyncHandler, saveHero, loadHeroes, deleteHero, saveStory, saveColoring, replaceLocalData } = await import('./storage');
    const calls: string[] = [];
    setSyncHandler({
      heroSaved: (h) => calls.push(`hero+${h.id}`),
      heroDeleted: (id) => calls.push(`hero-${id}`),
      storySaved: (s) => calls.push(`story+${s.id}`),
      storyDeleted: (id) => calls.push(`story-${id}`),
      coloringSaved: (id, v) => calls.push(`color+${id}|${v}`),
      profileSaved: (p) => calls.push(`profile+${p.name ?? ''}`),
    });
    setStorageScope('noa');
    saveHero(hero('dragon'));
    setStorageScope('ben');
    expect(loadHeroes()).toEqual([]); // Ben does not see Noa's hero
    saveHero(hero('shark'));
    saveStory({ id: 's1', heroId: 'shark', pages: [] } as unknown as import('../types/hero').Story);
    saveColoring('shark', 0, 'data:image/png;base64,A');
    deleteHero('shark');
    setStorageScope('noa');
    expect(loadHeroes().map((h) => h.id)).toEqual(['dragon']);
    replaceLocalData({ heroes: [hero('from-cloud')], stories: [], coloring: {} });
    expect(loadHeroes().map((h) => h.id)).toEqual(['from-cloud']);
    expect(calls).toEqual(['hero+dragon', 'hero+shark', 'story+s1', 'color+shark|0', 'hero-shark']);
    setSyncHandler(null);
    setStorageScope('');
  });
});

describe('the lab opens with the device copy; the cloud copy arrives later', () => {
  const hero = (id: string) => ({ id, name: id, imageUrl: 'data:image/svg+xml,x', animals: [] }) as unknown as Hero;
  const story = (id: string, heroId: string) => ({ id, heroId, pages: [] }) as unknown as Story;

  it("keeps what the child saved or deleted while the cloud copy was on its way, and tells the screen", async () => {
    const s = await import('./storage');
    s.setStorageScope('maya');
    s.saveHero(hero('old'));
    s.saveHero(hero('gone'));
    s.saveStory(story('gone-book', 'gone'));
    const seen = vi.fn();
    const stop = s.subscribeLocalData(seen);

    s.startCloudPull();
    s.saveHero(hero('new')); // made while the cloud copy was downloading
    s.deleteHero('gone'); // deleted meanwhile
    s.saveStory(story('new-book', 'new'));
    s.saveColoring('new', 0, 'data:image/png;base64,N');
    s.replaceLocalData({
      heroes: [hero('other-device'), hero('old'), hero('gone')],
      stories: [story('gone-book', 'gone'), story('cloud-book', 'old')],
      coloring: { 'gone|0': 'data:image/png;base64,G', 'old|0': 'data:image/png;base64,O' },
    });

    expect(s.loadHeroes().map((h) => h.id)).toEqual(['new', 'other-device', 'old']);
    expect(s.loadStories().map((b) => b.id)).toEqual(['new-book', 'cloud-book']);
    expect(s.loadColoring('new', 0)).toBe('data:image/png;base64,N');
    expect(s.loadColoring('old', 0)).toBe('data:image/png;base64,O');
    expect(s.loadColoring('gone', 0)).toBeNull();
    expect(seen).toHaveBeenCalledTimes(1);

    // The next cloud copy (no pull under way) simply replaces the device copy.
    s.replaceLocalData({ heroes: [hero('only')], stories: [], coloring: {} });
    expect(s.loadHeroes().map((h) => h.id)).toEqual(['only']);
    stop();
    s.setStorageScope('');
  });

  it('a failed cloud read stops the noting: the next cloud copy (already holding those changes) replaces as before', async () => {
    const s = await import('./storage');
    s.setStorageScope('tal');
    s.startCloudPull();
    s.saveHero(hero('mine')); // pushed to the cloud by the sync handler
    s.endCloudPull();
    expect(s.loadHeroes().map((h) => h.id)).toEqual(['mine']); // the device copy is untouched
    s.replaceLocalData({ heroes: [hero('mine'), hero('cloud')], stories: [], coloring: {} });
    expect(s.loadHeroes().map((h) => h.id)).toEqual(['mine', 'cloud']);
    s.setStorageScope('');
  });

  it('knows whether this account has a copy on the device', async () => {
    const s = await import('./storage');
    s.setStorageScope('first-time');
    expect(s.hasLocalData()).toBe(false);
    s.saveHero(hero('x'));
    expect(s.hasLocalData()).toBe(true);
    s.setStorageScope('');
  });
});

describe('big local store (IndexedDB) – no 5 MB ceiling', () => {
  const hero = (id: string) => ({ id, name: id, imageUrl: 'data:image/jpeg;base64,x', animals: [] }) as unknown as import('../types/hero').Hero;

  /** In-memory stand-in for IndexedDB. */
  const fakeDb = () => {
    const data = new Map<string, unknown>();
    return { data, get: async (k: string) => data.get(k), set: async (k: string, v: unknown) => void data.set(k, v) };
  };

  it('moves old localStorage data over once, then keeps everything out of localStorage', async () => {
    const s = await import('./storage');
    s.resetStorageForTests();
    localStorage.setItem(s.STORAGE_KEYS.heroes, JSON.stringify([hero('old')]));
    const db = fakeDb();
    await s.hydrateStorage(db);
    expect(s.loadHeroes().map((h) => h.id)).toEqual(['old']);
    expect(localStorage.getItem(s.STORAGE_KEYS.heroes)).toBeNull(); // space freed
    expect(db.data.get(s.STORAGE_KEYS.heroes)).toEqual([hero('old')]);

    // A write bigger than localStorage could ever hold still succeeds.
    const big = { ...hero('huge'), imageUrl: `data:image/jpeg;base64,${'A'.repeat(6_000_000)}` };
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    expect(s.saveHero(big)).toBe(true);
    await s.flushStorage();
    expect(setItem).not.toHaveBeenCalled();
    setItem.mockRestore();

    // Next visit: everything comes back from the store.
    s.resetStorageForTests();
    await s.hydrateStorage(db);
    expect(s.loadHeroes().map((h) => h.id)).toEqual(['huge', 'old']);
    s.resetStorageForTests();
  });

  it('loads each user’s own copy after switching scope', async () => {
    const s = await import('./storage');
    s.resetStorageForTests();
    const db = fakeDb();
    s.setStorageScope('noa');
    await s.hydrateStorage(db);
    s.saveHero(hero('dragon'));
    s.setStorageScope('ben');
    await s.hydrateStorage();
    expect(s.loadHeroes()).toEqual([]);
    s.setStorageScope('noa');
    await s.hydrateStorage();
    expect(s.loadHeroes().map((h) => h.id)).toEqual(['dragon']);
    s.setStorageScope('');
    s.resetStorageForTests();
  });
});

describe('read-aloud recordings are kept on the device', () => {
  const fakeDb = () => {
    const data = new Map<string, unknown>();
    return {
      data,
      get: async (k: string) => data.get(k),
      set: async (k: string, v: unknown) => void data.set(k, v),
      delete: async (k: string) => void data.delete(k),
    };
  };

  it('saves and loads a recording; the oldest go first beyond the limit', async () => {
    const s = await import('./storage');
    s.resetStorageForTests();
    const db = fakeDb();
    await s.hydrateStorage(db);
    const key = (n: number) => s.speechKey('Kore', `עמוד ${n}`);
    for (let n = 1; n <= 4; n++) await s.saveSpeech(key(n), new Blob([`audio ${n}`]), 3);
    expect(await s.loadSpeech(key(1))).toBeNull(); // dropped
    expect(await s.loadSpeech(key(4))).toBeInstanceOf(Blob);
    expect([...db.data.keys()].filter((k) => k.includes(':speech:v2:'))).toHaveLength(3);
    s.resetStorageForTests();
  });

  it('the key depends on the voice and the exact text', async () => {
    const { speechKey } = await import('./storage');
    expect(speechKey('Kore', 'שלום')).toBe(speechKey('Kore', 'שלום'));
    expect(speechKey('Kore', 'שלום')).not.toBe(speechKey('Puck', 'שלום'));
    expect(speechKey('Kore', 'שלום')).not.toBe(speechKey('Kore', 'שלום!'));
  });
});

describe('"הפרופיל שלי"', () => {
  it('is kept per user, reported to the cloud, and a cloud copy replaces it only when newer', async () => {
    const { setStorageScope, setSyncHandler, saveProfile, loadProfile, receiveCloudProfile, clearProfile } = await import('./storage');
    const sent: string[] = [];
    setSyncHandler({ heroSaved: vi.fn(), heroDeleted: vi.fn(), storySaved: vi.fn(), storyDeleted: vi.fn(), coloringSaved: vi.fn(), profileSaved: (p) => sent.push(p.name ?? '') });
    setStorageScope('noa');
    saveProfile({ name: 'נועה', age: '7-9' }, new Date('2026-12-10T00:00:00Z'));
    setStorageScope('ben');
    expect(loadProfile()).toEqual({});
    setStorageScope('noa');
    expect(loadProfile()).toMatchObject({ name: 'נועה', age: '7-9', updatedAt: '2026-12-10T00:00:00.000Z' });
    expect(sent).toEqual(['נועה']);

    expect(receiveCloudProfile({ name: 'ישן', updatedAt: '2026-12-01T00:00:00.000Z' })).toBe(false);
    expect(loadProfile().name).toBe('נועה');
    expect(receiveCloudProfile({ name: 'חדש', updatedAt: '2026-12-11T00:00:00.000Z' })).toBe(true);
    expect(loadProfile().name).toBe('חדש');
    clearProfile();
    expect(loadProfile()).toEqual({});
    setSyncHandler(null);
    setStorageScope('');
  });
});
