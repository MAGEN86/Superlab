import { applyCatalog } from '../data/catalog';
import { DEFAULT_APP_CONFIG, knownVoice, type AppConfig } from '../types/appConfig';
import type { Hero, Story } from '../types/hero';
import type { HallHero } from '../types/hall';
import { hallHeroOf, hallImage } from './hall';
import { currentAccessToken, LAB_API } from './auth';
import { loadSettings, saveSettings } from './storage';
import { t } from '../i18n';

/**
 * The owner's settings + content (admin page), loaded once at start-up from the lab server, plus the admin
 * page's server calls. Everything the admin page sees is checked on the server (ADMIN_EMAIL only).
 */

let config: AppConfig = DEFAULT_APP_CONFIG;
let admin = false;
/** The signed-in user's credits; null = credits are not used here (no accounts / local development). */
let credits: number | null = null;
/** The server can verify Google Play purchases (the Play app may show "🛒 buy credits"). */
let billing = false;
/** Credits the owner gave that the "🎉 קיבלתם N קרדיטים!" notice is showing now (0 = no notice). */
let giftNotice = 0;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

function setConfig(next: AppConfig): void {
  config = next;
  applyCatalog(next);
  notify();
}

function setCredits(next: number | null): void {
  if (next === credits) return;
  credits = next;
  notify();
}

/**
 * The server says the owner gave credits the user has not seen yet: show the notice (added to one already on screen)
 * and tell the server right away that this much was shown – so each grant is celebrated once, on one screen.
 */
function receiveGift(raw: unknown): void {
  const amount = typeof raw === 'number' && Number.isFinite(raw) ? Math.round(raw) : 0;
  if (amount <= 0) return;
  giftNotice += amount;
  notify();
  void fetch(`${LAB_API}?action=credit-gift-seen`, {
    method: 'POST',
    headers: { ...authHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ amount }),
  }).catch(() => undefined); // not saved → it is shown once more next time, never lost
}

const authHeaders = (): Record<string, string> => {
  const token = currentAccessToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
};

/** Merges a (possibly partial / older) config from the server over the defaults. */
export function normalizeConfig(raw: unknown): AppConfig {
  const r = (raw ?? {}) as Partial<AppConfig>;
  const d = DEFAULT_APP_CONFIG;
  const c = (r.catalog ?? {}) as Partial<AppConfig['catalog']>;
  const list = (k: 'animals' | 'powers' | 'wear' | 'gear') => ({ added: c[k]?.added ?? [], hidden: c[k]?.hidden ?? [] });
  return {
    catalog: {
      animals: list('animals'),
      powers: list('powers'),
      wear: list('wear'),
      gear: list('gear'),
      personality: { added: c.personality?.added ?? [], hidden: c.personality?.hidden ?? [] },
    },
    features: { ...d.features, ...r.features },
    limits: { ...d.limits, ...r.limits },
    credits: { ...d.credits, ...r.credits },
    announcement: typeof r.announcement === 'string' ? r.announcement : '',
    voices: { story: knownVoice(r.voices?.story, d.voices.story), questions: knownVoice(r.voices?.questions, d.voices.questions) },
  };
}

/**
 * The config the server sent last time, applied at once – so the lab can open without waiting for the server
 * (loadAppConfig then brings the current one). false = none saved on this device yet.
 */
export function applyCachedConfig(): boolean {
  const cached = loadSettings().configCache;
  if (cached === undefined || cached === null) return false;
  setConfig(normalizeConfig(cached));
  return true;
}

/** Called when the lab opens. Never throws: without the server the built-in defaults are used. */
export async function loadAppConfig(): Promise<void> {
  try {
    const res = await fetch(`${LAB_API}?action=config`, { headers: authHeaders() });
    if (!res.ok) return;
    const data = (await res.json()) as { config?: unknown; admin?: boolean; credits?: number | null; gift?: unknown; billing?: unknown; crown?: unknown };
    admin = Boolean(data.admin);
    crown = data.crown === true;
    billing = data.billing === true;
    credits = typeof data.credits === 'number' ? data.credits : null;
    setConfig(normalizeConfig(data.config));
    if (data.config !== undefined) saveSettings({ configCache: data.config });
    if (credits !== null) receiveGift(data.gift);
  } catch {
    // offline / local dev without the server → defaults
  }
}

export const appConfig = (): AppConfig => config;

/** 👑 This child's hero was last week's hero of the hall (the owner approved it): a crown on their picture this week. */
let crown = false;
export const wearsCrown = (): boolean => crown;
/** Tests / local preview only. */
export function setCrownForTests(on: boolean): void {
  crown = on;
  setConfig(config);
}

/* ---------- credits (charged by the server: every AI picture costs config.credits.perImage) ---------- */

export const currentCredits = (): number | null => credits;

/** The server is set up to check Google Play purchases. */
export const serverBilling = (): boolean => billing;

/** A new balance the server sent (after a purchase). */
export function setBalance(next: number): void {
  setCredits(next);
}

/** Credits for this many AI pictures (0 when pictures are free). */
export const priceOf = (pictures: number): number => Math.max(0, pictures) * config.credits.perImage;

/** Missing credits for this many pictures (0 = enough, or credits are not used here). */
export function creditsMissing(pictures: number): number {
  return credits === null ? 0 : Math.max(0, priceOf(pictures) - credits);
}

/** The friendly "not enough credits" message for the child. */
export function noCreditsMessage(missing: number): string {
  return missing === 1
    ? t('credits.noneOne')
    : t('credits.noneMany', { missing });
}

/** The title of the owner's-gift notice: "קיבלתם 14 קרדיטים!" / "קיבלתם קרדיט אחד!" */
export const giftTitle = (amount: number): string => (amount === 1 ? t('gift.titleOne') : t('gift.titleMany', { amount }));

export type CreditRequestResult = 'sent' | 'already' | 'failed';

/** "I need more credits" → the lab server sends the owner a Telegram message with quick-add buttons. */
export async function requestMoreCredits(): Promise<CreditRequestResult> {
  try {
    const res = await fetch(`${LAB_API}?action=request-credits`, { method: 'POST', headers: authHeaders() });
    if (!res.ok) return 'failed';
    const data = (await res.json()) as { sent?: boolean; alreadyAsked?: boolean };
    return data.sent ? 'sent' : data.alreadyAsked ? 'already' : 'failed';
  } catch {
    return 'failed';
  }
}

/** Re-reads the balance after something was drawn. Never throws. */
export async function refreshCredits(): Promise<void> {
  if (credits === null) return;
  try {
    const res = await fetch(`${LAB_API}?action=credits`, { headers: authHeaders() });
    if (!res.ok) return;
    const data = (await res.json()) as { credits?: unknown; gift?: unknown };
    if (typeof data.credits === 'number') setCredits(data.credits);
    receiveGift(data.gift);
  } catch {
    // keep the last known balance
  }
}

/** Credits in the "🎉 קיבלתם N קרדיטים!" notice now (0 = none). */
export const currentGiftNotice = (): number => giftNotice;

/** The child closed the notice. */
export function closeGiftNotice(): void {
  if (giftNotice === 0) return;
  giftNotice = 0;
  notify();
}

const CREDIT_CHECK_EVERY_MS = 2 * 60_000;

/**
 * Keeps the balance fresh while the lab is open, so an owner's gift shows up soon: when the app comes back to the
 * screen (tab / TWA reopened) and every 2 minutes while it is visible. Returns stop.
 */
export function watchCredits(): () => void {
  const check = () => {
    if (document.visibilityState === 'visible') void refreshCredits();
  };
  const timer = window.setInterval(check, CREDIT_CHECK_EVERY_MS);
  document.addEventListener('visibilitychange', check);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener('visibilitychange', check);
  };
}
/** UI hint only – the server checks every admin call itself. */
export const isAdmin = (): boolean => admin;

/** Calls back whenever the config changes (admin saves). Returns unsubscribe. */
export function subscribeConfig(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/* ---------- admin page (server-checked) ---------- */

export interface AdminUser {
  id: string;
  email: string | null;
  name: string | null;
  avatar_url: string | null;
  approved: boolean;
  created_at: string;
  last_sign_in_at: string | null;
  last_active: string | null;
  heroes: number;
  stories: number;
  coloring: number;
  images_today: number;
  ai_week: number;
  credits: number;
}

export interface AdminOverview {
  users: number;
  approved: number;
  active_week: number;
  active_today: number;
  heroes: number;
  stories: number;
  coloring: number;
  images_today: number;
  ai_today: number;
  days: { day: string; images: number; creations: number; users: number }[];
}

export interface ActivityRow {
  id: number;
  user_id: string | null;
  kind: string;
  detail: string | null;
  created_at: string;
}

export interface PurchaseRow {
  id: number;
  user_id: string | null;
  product_id: string;
  credits: number;
  test: boolean;
  order_id: string | null;
  created_at: string;
}

/** 🏛️ A hall entry this week, as the admin page sees it (any status, with the owner-only ranking numbers). */
export interface AdminHallEntry {
  id: string;
  user_id: string | null;
  status: 'pending' | 'approved' | 'rejected' | 'removed';
  hero: HallHero;
  nickname: string;
  emoji: string;
  submitted_at: string;
  duels: number;
  wins: number;
}

/** 👑 A week's winner row ('none' = no hero had enough duels). */
export interface AdminHallWinner {
  week: string;
  entry_id: string | null;
  user_id: string | null;
  hero: HallHero | null;
  nickname: string | null;
  emoji: string | null;
  duels: number;
  wins: number;
  status: 'pending' | 'approved' | 'skipped' | 'none';
  /** Gift credits after ✅: null = not decided yet, 0 = none. */
  prize?: number | null;
  /** Set by hand on the admin page. */
  manual?: boolean;
  decided_at: string | null;
}

/** 🧪 One of the owner's lab heroes in the hall (shown every week, never wins). */
export interface AdminLabHero {
  id: string;
  hero_id: string;
  hero: HallHero;
  submitted_at: string;
  duels: number;
  wins: number;
}

export interface AdminHall {
  week: string;
  /** The week whose winner is shown at the top of the hall now. */
  championWeek: string;
  minDuels: number;
  credits: number;
  entries: AdminHallEntry[];
  lab: AdminLabHero[];
  labMax: number;
  winners: AdminHallWinner[];
  /** false = the hall's table is not in the database yet. */
  ready: boolean;
}

export interface AdminUserData {
  heroes: { data: Hero; updated_at: string }[];
  stories: { id: string; hero_id: string; updated_at: string; title: string | null }[];
  coloring: { hero_id: string }[];
}

async function adminFetch<T>(action: string, params: Record<string, string> = {}, body?: unknown): Promise<T> {
  const query = new URLSearchParams({ action, ...params }).toString();
  const res = await fetch(`${LAB_API}?${query}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { ...authHeaders(), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`admin ${action} ${res.status}`);
  return (await res.json()) as T;
}

export const adminApi = {
  overview: () => adminFetch<{ overview: AdminOverview; users: AdminUser[]; config: unknown; adminId: string }>('admin-overview'),
  activity: (user?: string, before?: number) =>
    adminFetch<{ rows: ActivityRow[] }>('admin-activity', {
      ...(user ? { user } : {}),
      ...(before ? { before: String(before) } : {}),
    }),
  user: (user: string, offset = 0) => adminFetch<AdminUserData>('admin-user', { user, offset: String(offset) }),
  story: (id: string) => adminFetch<{ story: Story }>('admin-story', { id }),
  purchases: () => adminFetch<{ rows: PurchaseRow[] }>('admin-purchases'),
  /** 🏛️ This week's hall (every entry, any status) and the winners so far. */
  hall: () => adminFetch<AdminHall>('admin-hall'),
  /** A hall entry's picture (any status) as a local address for <img> – revoke it when done. */
  async hallPicture(id: string): Promise<string> {
    const res = await fetch(`${LAB_API}?action=admin-hall-picture&id=${encodeURIComponent(id)}`, { headers: authHeaders() });
    if (!res.ok) throw new Error(`admin hall picture ${res.status}`);
    return URL.createObjectURL(await res.blob());
  },
  /** ✅ approve / ❌ reject (pending) or 🗑️ take out (pending / approved) – the same steps as the Telegram buttons. */
  hallEntry: (entry: string, decision: 'approve' | 'reject' | 'remove') =>
    adminFetch<{ changed: boolean; status?: AdminHallEntry['status'] }>('admin-hall-entry', {}, { entry, decision }),
  /** 🧪 Puts one of the owner's own heroes in the hall as a lab hero (it plays every week, never wins). */
  async addLabHero(hero: Hero): Promise<void> {
    await adminFetch<{ ok: boolean }>('admin-hall-lab', {}, { heroId: hero.id, hero: hallHeroOf(hero), image: await hallImage(hero) });
  },
  removeLabHero: (entry: string) => adminFetch<{ ok: boolean }>('admin-hall-lab-remove', {}, { entry }),
  /** 👑 Shows this hall hero (a child's or a lab hero) as the hall's winner right now – no credits. */
  setChampion: (entry: string) => adminFetch<{ ok: boolean }>('admin-hall-champion', {}, { entry }),
  /** 👑 Takes the shown winner off the top of the hall. */
  clearChampion: () => adminFetch<{ ok: boolean }>('admin-hall-champion-clear', {}, {}),
  /** 👑 The week's winner: ✅ crown / ❌ not this week; then 🪙 gift the credits / none. */
  hallWinner: (week: string, decision: 'approve' | 'skip' | 'gift' | 'nogift') => adminFetch<{ changed: boolean; text: string }>('admin-hall-winner', {}, { week, decision }),
  /** How many different users reached each step (open → wizard → hero → story) in the last `days` days. */
  funnel: (days: number) => adminFetch<{ days: number; steps: { step: string; users: number }[] }>('admin-funnel', { days: String(days) }),
  /** 📣 New users in the last `days` days, and how many came from each marked link (?src=). */
  sources: (days: number) =>
    adminFetch<{ days: number; newUsers: number; sources: { source: string; users: number }[] }>('admin-sources', { days: String(days) }),
  coloring: (user: string, hero: string) => adminFetch<{ url: string }>('admin-coloring', { user, hero }),
  /** 🦉 The battle questions' recordings kept on the server (lang + question + version), and keep one more. */
  hallVoices: () => adminFetch<{ rows: { lang: string; question: string; version: string }[] }>('admin-hall-voices'),
  saveHallVoice: (row: { lang: string; question: string; version: string; audio: string }) => adminFetch<{ ok: boolean }>('admin-hall-voice', {}, row),
  setAccess: (user: string, approved: boolean) => adminFetch<{ ok: boolean }>('admin-access', {}, { user, approved }),
  /** add (may be negative) or set an exact balance. The owner may change their own credits too. */
  async changeCredits(user: string, mode: 'add' | 'set', amount: number, isMe: boolean): Promise<number> {
    const { credits: balance } = await adminFetch<{ credits: number }>('admin-credits', {}, { user, mode, amount });
    if (isMe) setCredits(balance);
    return balance;
  },
  async saveConfig(next: AppConfig): Promise<AppConfig> {
    const data = await adminFetch<{ config: unknown }>('admin-config', {}, next);
    const saved = normalizeConfig(data.config);
    setConfig(saved);
    return saved;
  },
};
