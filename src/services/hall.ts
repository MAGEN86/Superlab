import type { AppConfig } from '../types/appConfig';
import type { HallEntry, HallHero, HallMine, HallState, HallStatus } from '../types/hall';
import type { Hero } from '../types/hero';
import type { KidProfile } from '../types/profile';
import { accountsEnabled, currentAccessToken, LAB_API } from './auth';
import { compressImage } from './imageUtils';
import { loadHeroes } from './storage';

/**
 * 🏛️ The Hall of Heroes: a shared hall where every child may show ONE hero a week (a new one replaces the old).
 * Every entry waits for the owner's approval (Telegram ✅ / ❌); only approved entries are shown to everyone, by the
 * child's nickname + lab emoji only. The week starts on Friday at 12:00 Israel time (api/lab.ts hallWeek).
 *
 * The hall lives on the server (api/lab.ts: hall / hall-submit / hall-picture). Local development without accounts
 * gets a pretend hall made of this device's heroes (`demo`), so the screens can be tried without a server.
 */

/** Is the hall's door shown? Published site: when the owner opened it (admin page) – the owner always sees it. */
export function hallAvailable(features: AppConfig['features'], admin: boolean): boolean {
  if (!accountsEnabled()) return import.meta.env.DEV;
  return features.hall || admin;
}

export type HallErrorCode = 'nickname' | 'picture' | 'removed' | 'busy' | 'offline';

/** A hall call failed – `code` says why (each has its own message in the app). */
export class HallError extends Error {
  readonly code: HallErrorCode;
  constructor(code: HallErrorCode) {
    super(`hall: ${code}`);
    this.code = code;
  }
}

const RASTER = /^data:image\/(jpeg|png|webp);base64,/;
/** The server takes pictures up to ~2 MB of base64 – bigger ones are shrunk first. */
const MAX_PICTURE = 1_900_000;

/** Can this hero go to the hall? Only real AI pictures (a demo drawing can't). */
export const canShowInHall = (hero: Hero): boolean => !hero.isMock && RASTER.test(hero.imageUrl);

/** The hall's copy of a hero: the name, the two animals, up to 3 powers, the language. */
export function hallHeroOf(hero: Hero): HallHero {
  return {
    name: hero.name.trim(),
    animals: [hero.animals[0], hero.animals[1]],
    powers: hero.powers.slice(0, 3),
    lang: hero.lang,
  };
}

/* ---------- what the app knows of the hall (the home door shows it too) ---------- */

let state: HallState | null = null;
let loadedAt = 0;
const listeners = new Set<() => void>();
const setState = (next: HallState | null) => {
  state = next;
  listeners.forEach((l) => l());
};

/** The hall as last loaded (null = not loaded yet). */
export const hallSnapshot = (): HallState | null => state;

export function subscribeHall(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/* ---------- demo hall (local development without accounts) ---------- */

const DEMO_NAMES = ['ברק', 'זיקית', 'כוכב', 'סופה', 'ניצוץ', 'פלא', 'טורנדו', 'קשת'];
const DEMO_EMOJIS = ['🦁', '🦄', '🚀', '🐲', '⚡', '🦊', '🐙', '🌈'];
let demoMine: { hero: Hero; nickname: string; emoji: string } | null = null;

function demoHall(): HallState {
  const heroes = loadHeroes();
  const entries: HallEntry[] = heroes
    .filter((h) => h.id !== demoMine?.hero.id)
    .slice(0, 24)
    .map((h, i) => ({
      id: `demo-${h.id}`,
      hero: hallHeroOf(h),
      nickname: DEMO_NAMES[i % DEMO_NAMES.length],
      emoji: DEMO_EMOJIS[i % DEMO_EMOJIS.length],
      picture: h.imageUrl,
      mine: false,
    }));
  let mine: HallMine | null = null;
  if (demoMine) {
    const { hero } = demoMine;
    mine = { id: `demo-mine-${hero.id}`, heroId: hero.id, status: 'approved', hero: hallHeroOf(hero), picture: hero.imageUrl };
    entries.unshift({ id: mine.id, hero: mine.hero, nickname: demoMine.nickname, emoji: demoMine.emoji, picture: hero.imageUrl, mine: true });
  }
  return { week: 'demo', entries, mine, demo: true };
}

/* ---------- server calls ---------- */

const authHeaders = (): Record<string, string> => {
  const token = currentAccessToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
};

/** Loads this week's hall (throws HallError). `maxAgeMs` = reuse a copy loaded that recently. */
export async function loadHall(maxAgeMs = 0): Promise<HallState> {
  if (state && maxAgeMs > 0 && Date.now() - loadedAt < maxAgeMs) return state;
  if (!accountsEnabled()) {
    setState(demoHall());
    loadedAt = Date.now();
    return state!;
  }
  let res: Response;
  try {
    res = await fetch(`${LAB_API}?action=hall`, { headers: authHeaders() });
  } catch {
    throw new HallError('offline');
  }
  if (!res.ok) throw new HallError('busy');
  const data = (await res.json()) as HallState;
  setState({ week: data.week, entries: Array.isArray(data.entries) ? data.entries : [], mine: data.mine ?? null });
  loadedAt = Date.now();
  return state!;
}

/**
 * Sends a hero to the hall this week (replaces the child's earlier one). Resolves with the new status: 'pending'
 * (waits for the owner) or 'approved' (the owner's own hero / demo). Throws HallError.
 */
export async function submitToHall(hero: Hero, profile: KidProfile): Promise<HallStatus> {
  const nickname = profile.name?.trim() ?? '';
  if (!nickname) throw new HallError('nickname');
  if (!canShowInHall(hero)) throw new HallError('picture');
  if (!accountsEnabled()) {
    demoMine = { hero, nickname, emoji: profile.emoji ?? '🧑‍🔬' };
    setState(demoHall());
    return 'approved';
  }
  let image = hero.imageUrl;
  if (image.length > MAX_PICTURE) image = await compressImage(image, 1280, 0.88).catch(() => image);
  let res: Response;
  try {
    res = await fetch(`${LAB_API}?action=hall-submit`, {
      method: 'POST',
      headers: { ...authHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ heroId: hero.id, hero: hallHeroOf(hero), nickname, emoji: profile.emoji ?? '', image }),
    });
  } catch {
    throw new HallError('offline');
  }
  if (!res.ok) {
    const error = ((await res.json().catch(() => null)) as { error?: string } | null)?.error;
    throw new HallError(error === 'nickname' ? 'nickname' : error === 'picture' ? 'picture' : error === 'removed' ? 'removed' : 'busy');
  }
  const { status } = (await res.json()) as { status: HallStatus };
  // The hall again, so "my hero" shows the new state.
  await loadHall().catch(() => undefined);
  return status;
}
