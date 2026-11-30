import { applyCatalog } from '../data/catalog';
import { DEFAULT_APP_CONFIG, type AppConfig } from '../types/appConfig';
import type { Hero, Story } from '../types/hero';
import { currentAccessToken, LAB_API } from './auth';

/**
 * The owner's settings + content (admin page), loaded once at start-up from the lab server, plus the admin
 * page's server calls. Everything the admin page sees is checked on the server (ADMIN_EMAIL only).
 */

let config: AppConfig = DEFAULT_APP_CONFIG;
let admin = false;
/** The signed-in user's credits; null = credits are not used here (no accounts / local development). */
let credits: number | null = null;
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
  };
}

/** Called before the lab opens. Never throws: without the server the built-in defaults are used. */
export async function loadAppConfig(): Promise<void> {
  try {
    const res = await fetch(`${LAB_API}?action=config`, { headers: authHeaders() });
    if (!res.ok) return;
    const data = (await res.json()) as { config?: unknown; admin?: boolean; credits?: number | null };
    admin = Boolean(data.admin);
    credits = typeof data.credits === 'number' ? data.credits : null;
    setConfig(normalizeConfig(data.config));
  } catch {
    // offline / local dev without the server → defaults
  }
}

export const appConfig = (): AppConfig => config;

/* ---------- credits (charged by the server: every AI picture costs config.credits.perImage) ---------- */

export const currentCredits = (): number | null => credits;

/** Credits for this many AI pictures (0 when pictures are free). */
export const priceOf = (pictures: number): number => Math.max(0, pictures) * config.credits.perImage;

/** Missing credits for this many pictures (0 = enough, or credits are not used here). */
export function creditsMissing(pictures: number): number {
  return credits === null ? 0 : Math.max(0, priceOf(pictures) - credits);
}

/** The friendly "not enough credits" message for the child. */
export function noCreditsMessage(missing: number): string {
  return missing === 1
    ? '🪙 חסר עוד קרדיט אחד בשביל זה. בקשו ממנהל המעבדה להוסיף קרדיטים.'
    : `🪙 חסרים עוד ${missing} קרדיטים בשביל זה. בקשו ממנהל המעבדה להוסיף קרדיטים, או בחרו ספר קצר יותר.`;
}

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
    const data = (await res.json()) as { credits?: unknown };
    if (typeof data.credits === 'number') setCredits(data.credits);
  } catch {
    // keep the last known balance
  }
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
  coloring: (user: string, hero: string) => adminFetch<{ url: string }>('admin-coloring', { user, hero }),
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
