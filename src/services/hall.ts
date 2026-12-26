import type { AppConfig } from '../types/appConfig';
import type { DuelResult, HallChampion, HallDuel, HallEntry, HallHero, HallMine, HallState, HallStatus } from '../types/hall';
import { HALL_QUESTIONS } from '../data/hallQuestions';
import type { Hero } from '../types/hero';
import type { KidProfile } from '../types/profile';
import { accountsEnabled, currentAccessToken, LAB_API } from './auth';
import { asJpeg, compressImage } from './imageUtils';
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

/** Who made a hall hero, as shown: the emoji + nickname (a 🧪 lab hero: the owner's), or פרופסור ינשופי for a lab hero with none. */
export const inventorOf = (e: { emoji: string; nickname: string; house?: boolean }, t: (key: 'hall.labWho') => string): string =>
  e.house && !e.nickname ? t('hall.labWho') : `${e.emoji} ${e.nickname}`;

/** The hero's picture as the server takes it: JPEG (it goes to Telegram too), shrunk first when too big. */
export async function hallImage(hero: Hero): Promise<string> {
  return hero.imageUrl.length > MAX_PICTURE ? compressImage(hero.imageUrl, 1280, 0.88).catch(() => hero.imageUrl) : asJpeg(hero.imageUrl);
}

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
  // A pretend winner, so the champion's place can be seen locally: the first hero of the hall.
  const first = entries.find((e) => !e.mine);
  const champion: HallChampion | null = first
    ? { week: 'demo', hero: first.hero, nickname: first.nickname, emoji: first.emoji, picture: first.picture, duels: 24, wins: 17, mine: false }
    : null;
  return { week: 'demo', entries, mine, demo: true, champion };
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
  setState({ week: data.week, entries: Array.isArray(data.entries) ? data.entries : [], mine: data.mine ?? null, champion: data.champion ?? null });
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
  const image = await hallImage(hero);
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

/* ---------- ⚔️ duels ---------- */

/** Counted picks a day (api/lab.ts HALL_COUNTED_A_DAY). */
const COUNTED_A_DAY = 20;
let demoLeft = COUNTED_A_DAY;
let demoLastQuestion = '';
/** Tests: a fresh demo day (20 picks again). */
export function resetDemoDuelsForTests() {
  demoLeft = COUNTED_A_DAY;
}

function demoDuel(): DuelDraw {
  // Demo hall (local development): never "see you tomorrow" – a new demo day starts, so testing can go on.
  if (demoLeft <= 0) demoLeft = COUNTED_A_DAY;
  const others = (state?.entries ?? demoHall().entries).filter((e) => !e.mine);
  if (others.length < 2) return { duel: null, left: demoLeft };
  const i = Math.floor(Math.random() * others.length);
  let j = Math.floor(Math.random() * (others.length - 1));
  if (j >= i) j += 1;
  const questions = HALL_QUESTIONS.filter((q) => q.id !== demoLastQuestion);
  const question = questions[Math.floor(Math.random() * questions.length)].id;
  demoLastQuestion = question;
  return { duel: { id: `demo-duel-${Date.now()}`, question, a: others[i], b: others[j] }, left: demoLeft };
}

/** A drawn duel. `done` = today's 20 picks are used – no more duels until tomorrow. */
export interface DuelDraw {
  duel: HallDuel | null;
  left: number;
  done?: boolean;
}

/**
 * A new duel: two hall heroes (never the child's own) + a battle question. `duel` null = not enough heroes in the hall
 * yet, or `done`. `left` = counted picks left today. Throws HallError.
 */
export async function drawDuel(): Promise<DuelDraw> {
  if (!accountsEnabled()) return demoDuel();
  let res: Response;
  try {
    res = await fetch(`${LAB_API}?action=hall-duel`, { method: 'POST', headers: authHeaders() });
  } catch {
    throw new HallError('offline');
  }
  if (!res.ok) throw new HallError('busy');
  const data = (await res.json()) as { duel?: HallDuel; few?: boolean; done?: boolean; left?: number };
  return { duel: data.duel ?? null, left: Number(data.left ?? 0), done: Boolean(data.done) };
}

/** The child's pick in a duel (once). Throws HallError. */
export async function voteDuel(duel: HallDuel, pick: string): Promise<DuelResult> {
  if (!accountsEnabled()) {
    const counted = demoLeft > 0;
    if (counted) demoLeft -= 1;
    // The 20th demo pick: the counter starts again (no stop in the demo hall – local testing goes on).
    if (demoLeft === 0) demoLeft = COUNTED_A_DAY;
    return { counted, left: demoLeft, share: Math.random() < 0.25 ? null : 35 + Math.floor(Math.random() * 50) };
  }
  let res: Response;
  try {
    res = await fetch(`${LAB_API}?action=hall-vote`, {
      method: 'POST',
      headers: { ...authHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ duel: duel.id, pick }),
    });
  } catch {
    throw new HallError('offline');
  }
  if (!res.ok) throw new HallError('busy');
  const data = (await res.json()) as Partial<DuelResult>;
  return { counted: Boolean(data.counted), left: Number(data.left ?? 0), share: typeof data.share === 'number' ? data.share : null };
}

/* ---------- ⏰ the week's close ---------- */

/** Israel wall-clock parts of a moment. */
function israelParts(now: number) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23', weekday: 'short' })
      .formatToParts(new Date(now))
      .map((p) => [p.type, p.value]),
  );
  return { weekday: String(parts.weekday), y: Number(parts.year), m: Number(parts.month), d: Number(parts.day), h: Number(parts.hour), min: Number(parts.minute) };
}

/** When this hall week closes: the next Friday at 12:00 Israel time (api/lab.ts hallWeek starts the next one). */
export function hallWeekEnds(now: number): number {
  const p = israelParts(now);
  const wall = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min);
  const offset = Math.round((wall - now) / 60_000) * 60_000; // Israel's distance from UTC right now
  let ahead = (5 - ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday) + 7) % 7;
  if (ahead === 0 && p.h >= 12) ahead = 7;
  return Date.UTC(p.y, p.m - 1, p.d + ahead, 12) - offset;
}
