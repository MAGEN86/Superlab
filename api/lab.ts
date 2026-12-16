import { createHash, createHmac, createSign, timingSafeEqual } from 'node:crypto';

/**
 * The lab's server (one Vercel Function, /api/lab). Secrets live ONLY here.
 *
 *  GET  /api/lab?action=status                       → { ai, signedIn, approved }
 *  POST /api/lab?action=request-access {source?}     → new user: let in automatically + a Telegram notice to the owner
 *                                                      (📣 source = the ?src= of the link that brought them, logged once)
 *                                                      (once, no buttons – blocking is done on the admin page);
 *                                                      blocked users stay out → { approved }
 *  GET  /api/lab?action=approve&user=…&sig=…         → older Telegram "approve" buttons: approves the user (HTML page)
 *  POST /api/lab?action=generate&model=…             → one Gemini `generateContent` call (approved users only)
 *  GET  /api/lab?action=config                       → app settings + content (public), { admin, credits } for the user
 *                                                      (the first call of a new user gives the welcome credits)
 *  GET  /api/lab?action=credits                      → { credits, gift } of the signed-in user
 *  POST /api/lab?action=credit-gift-seen {amount}     → the "you got credits!" notice was shown (clears that much gift)
 *  POST /api/lab?action=report                       → 🚩 a child / parent reports a picture or text (Telegram photo to the owner)
 *  POST /api/lab?action=delete-account               → deletes the signed-in user's account and all their data
 *  POST /api/lab?action=hero-created                 → Telegram photo of a new hero to the owner (approved users,
 *                                                      rate-limited; the owner's own heroes are not reported)
 *  POST /api/lab?action=story-created                → the same for a new book: title, heroes, pages + a page picture
 *  POST /api/lab?action=request-credits              → "I need more credits": Telegram to the owner with +5 / +10 / +20
 *                                                      buttons (once an hour per user)
 *  GET  /api/lab?action=grant-credits&user&amount&t&sig → the owner's Telegram button (signed, works once per request)
 *  POST /api/lab?action=purchase {productId, purchaseToken} → 🛒 a Google Play credit purchase (the Play app): verified
 *                                                      with Google, recorded once (record_purchase), credits added,
 *                                                      consumed at Google, Telegram to the owner → { credits, added }
 *  POST /api/lab?action=client-error                 → 🐞 an error in the app: logged + a Telegram alert to the owner
 *                                                      (10 an hour per user; the same error alerts at most once an hour)
 *  GET  /api/lab?action=hall                         → 🏛️ the Hall of Heroes of this week: approved entries (random order) + mine
 *  GET  /api/lab?action=hall-picture&id=…&v=…         → an approved entry's picture (public, cached – the id is a UUID)
 *  POST /api/lab?action=hall-submit {heroId, hero, nickname, emoji, image} → show one hero this week (replaces mine);
 *                                                      waits for the owner's ✅ / ❌ Telegram buttons (the owner's own: at once)
 *  GET  /api/lab?action=hall-review&entry&t&d&sig     → those buttons (signed, once; d = approve / reject / remove)
 *  POST /api/lab?action=hall-duel                     → ⚔️ a new duel: two hall heroes (never mine) + a battle question
 *  POST /api/lab?action=hall-vote {duel, pick}        → my pick (once; the first 20 a day count) → {counted, left, share}
 *  POST /api/lab?action=funnel {step}                → a step the child reached (wizard drop-off stats on the admin page;
 *                                                      once per user + step per 30 min; the owner's own steps are skipped)
 *  admin-* actions                                   → the owner's admin page (ADMIN_EMAIL only, checked on every call):
 *       GET admin-overview / admin-activity / admin-user / admin-story / admin-coloring / admin-funnel / admin-sources /
 *       admin-purchases / admin-hall / admin-hall-picture,
 *       POST admin-config (save settings + content) / admin-access (approve or block a user) /
 *       admin-credits (add / remove / set a user's credits – the owner's own too)
 *       / admin-hall-entry (✅ ❌ 🗑️ a hall hero) / admin-hall-winner (✅ ❌ the week's winner)
 *       / admin-hall-lab, admin-hall-lab-remove (🧪 the owner's lab heroes in the hall – they never win)
 *       / admin-hall-champion, admin-hall-champion-clear (👑 set / take off the shown winner by hand)
 *
 * CREDITS: every AI picture costs `config.credits.perImage` credits (a coloring page is free – isColoringRequest), taken on the server BEFORE the picture is drawn
 * (atomic `spend_credits`) and given back if drawing fails. Text and read-aloud are free. Not enough → 402.
 * OWNER GRANTS (admin page add / set up, Telegram +5 / +10 / +20) are also noted as an unseen gift on the profile
 * (`note_credit_gift`); config / credits return it as `gift` and the app shows "🎉 קיבלתם N קרדיטים!" once, then calls
 * credit-gift-seen. The welcome gift and refunds of failed pictures are NOT gifts.
 *
 * OPEN MODE (temporary, decided by the owner): while accounts are not configured on the server
 * (no SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY) anyone may use the AI, with tighter limits per visitor
 * (MAX_IMAGES_PER_DAY_OPEN, default 20 per server instance). Configuring Supabase closes it automatically.
 *
 * Identity = the user's Supabase session (Authorization: Bearer <access token>, Google sign-in).
 * Approval = `profiles.approved`, changed only here with the service-role key (users can't approve themselves).
 *
 * Gemini protection: approved users only, model allowlist, generateContent only, field whitelist,
 * size/time limits, per-user rate limit and a daily image cap (best effort per server instance –
 * the real money limit is the Google Cloud budget cap, see DEPLOY.md).
 *
 * Environment: GEMINI_API_KEY, SUPABASE_URL (or VITE_SUPABASE_URL), SUPABASE_SERVICE_ROLE_KEY,
 * TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, optional TELEGRAM_SALES_CHAT_ID (🛒 sales in a chat of their own – own sound),
 * APPROVE_SECRET, ADMIN_EMAIL (auto-approved),
 * GOOGLE_PLAY_SERVICE_ACCOUNT (the service account's JSON key, plain or base64 – lets the server check Play purchases;
 * without it the app shows no "buy" button), optional PLAY_PACKAGE_NAME (com.magen86.superlab),
 * optional GEMINI_ALLOWED_MODELS, MAX_REQUESTS_PER_MINUTE (30), MAX_IMAGES_PER_DAY (40 per user – the admin page
 * can change both).
 *
 * Activity log (`activity` table): AI calls, visits, access requests and admin actions are written here; new
 * heroes / books / coloring pages are logged by database triggers (supabase/schema.sql).
 */

export type LabEnv = Record<string, string | undefined>;

export interface LabDeps {
  fetch: typeof fetch;
  now: () => number;
  /** Pause (waiting for a picture another request is drawing). Tests pass a fake one. */
  sleep?: (ms: number) => Promise<void>;
}

const pause = (deps: LabDeps, ms: number) => (deps.sleep ? deps.sleep(ms) : new Promise<void>((resolve) => setTimeout(resolve, ms)));

interface SessionUser {
  id: string;
  email: string;
  name: string;
  /** Signed in with Google. Only Google users are let in automatically (and only they can be the owner); email +
   *  password accounts (the Google Play reviewers' test account) wait for the owner's approval on the admin page. */
  google: boolean;
}

interface Profile {
  approved: boolean;
  /** Set only by the owner. Blocked users are never let in automatically. */
  blocked?: boolean;
  credits?: number;
  credit_request_at?: string | null;
  notified_at: string | null;
  email: string | null;
  name: string | null;
}

const GOOGLE = 'https://generativelanguage.googleapis.com/v1beta/models';
const MAX_BODY_BYTES = 5 * 1024 * 1024;
const UPSTREAM_TIMEOUT_MS = 55_000;
const ALLOWED_FIELDS = ['contents', 'generationConfig', 'systemInstruction', 'safetySettings'] as const;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

const html = (status: number, title: string, text: string) =>
  new Response(
    `<!doctype html><html lang="he" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` +
      `<title>${escapeHtml(title)}</title><body style="font-family:system-ui;background:#0b1026;color:#fff;display:grid;place-items:center;min-height:100vh;margin:0">` +
      `<div style="text-align:center;padding:24px"><h1>${escapeHtml(title)}</h1><p style="font-size:20px">${escapeHtml(text)}</p></div></body></html>`,
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } },
  );

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

const safeEqual = (a: string, b: string) => {
  const ha = createHash('sha256').update(a).digest();
  const hb = createHash('sha256').update(b).digest();
  return timingSafeEqual(ha, hb);
};

/** Signature of the approve link (only the owner's Telegram message contains it). */
export function approveSignature(userId: string, secret: string): string {
  return createHmac('sha256', secret).update(`approve:${userId}`).digest('hex');
}

export function allowedModels(env: LabEnv): Set<string> {
  const list = env.GEMINI_ALLOWED_MODELS
    ? env.GEMINI_ALLOWED_MODELS.split(',')
    : [env.VITE_GEMINI_TEXT_MODEL, env.VITE_GEMINI_TEXT_FALLBACK_MODEL, env.VITE_GEMINI_IMAGE_MODEL, env.VITE_GEMINI_TTS_MODEL];
  return new Set(list.map((m) => m?.trim()).filter((m): m is string => Boolean(m)));
}

const supabaseUrl = (env: LabEnv) => (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
const authReady = (env: LabEnv) => Boolean(supabaseUrl(env) && env.SUPABASE_SERVICE_ROLE_KEY);
const serviceHeaders = (env: LabEnv) => ({
  apikey: env.SUPABASE_SERVICE_ROLE_KEY!,
  Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
  'Content-Type': 'application/json',
});

/* ---------- Supabase helpers (REST, no SDK needed on the server) ---------- */

/** Who is calling? Validates the user's access token with Supabase Auth. Short cache per token. */
const sessionCache = new Map<string, { user: SessionUser; exp: number }>();

async function sessionUser(request: Request, env: LabEnv, deps: LabDeps): Promise<SessionUser | null> {
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim();
  if (!token || !authReady(env)) return null;
  const cached = sessionCache.get(token);
  if (cached && cached.exp > deps.now()) return cached.user;
  const res = await deps.fetch(`${supabaseUrl(env)}/auth/v1/user`, {
    headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY!, Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    id?: string;
    email?: string;
    user_metadata?: { full_name?: string; name?: string };
    app_metadata?: { provider?: string; providers?: string[] };
  };
  if (!data.id) return null;
  const google = data.app_metadata?.provider === 'google' || Boolean(data.app_metadata?.providers?.includes('google'));
  const user = { id: data.id, email: data.email ?? '', name: data.user_metadata?.full_name || data.user_metadata?.name || data.email || '', google };
  sessionCache.set(token, { user, exp: deps.now() + 60_000 });
  return user;
}

async function loadProfile(userId: string, env: LabEnv, deps: LabDeps): Promise<Profile | null> {
  const res = await deps.fetch(`${supabaseUrl(env)}/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}&select=approved,blocked,notified_at,email,name,credits,credit_request_at`, {
    headers: serviceHeaders(env),
  });
  if (!res.ok) return null;
  const rows = (await res.json()) as Profile[];
  return rows[0] ?? null;
}

async function updateProfile(userId: string, patch: Record<string, unknown>, env: LabEnv, deps: LabDeps): Promise<boolean> {
  const res = await deps.fetch(`${supabaseUrl(env)}/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    headers: { ...serviceHeaders(env), Prefer: 'return=minimal' },
    body: JSON.stringify(patch),
  });
  return res.ok;
}

/** Atomically take a credit request: clears credit_request_at only while it still equals `requestedAt`. True = we got it. */
async function claimCreditRequest(userId: string, requestedAt: string, env: LabEnv, deps: LabDeps): Promise<boolean> {
  const res = await deps.fetch(
    `${supabaseUrl(env)}/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}&credit_request_at=eq.${encodeURIComponent(requestedAt)}&select=id`,
    {
      method: 'PATCH',
      headers: { ...serviceHeaders(env), Prefer: 'return=representation' },
      body: JSON.stringify({ credit_request_at: null }),
    },
  );
  if (!res.ok) return false;
  const rows = (await res.json()) as unknown[];
  return Array.isArray(rows) && rows.length === 1;
}

async function createProfile(user: SessionUser, env: LabEnv, deps: LabDeps): Promise<void> {
  await deps.fetch(`${supabaseUrl(env)}/rest/v1/profiles`, {
    method: 'POST',
    headers: { ...serviceHeaders(env), Prefer: 'resolution=ignore-duplicates,return=minimal' },
    body: JSON.stringify({ id: user.id, email: user.email, name: user.name }),
  });
}

/** Approval check for AI calls (cached a minute so every page turn doesn't hit the database). */
const approvedCache = new Map<string, number>();

async function isApproved(user: SessionUser, env: LabEnv, deps: LabDeps): Promise<boolean> {
  const until = approvedCache.get(user.id);
  if (until && until > deps.now()) return true;
  const profile = await loadProfile(user.id, env, deps);
  if (profile?.approved) approvedCache.set(user.id, deps.now() + 60_000);
  return Boolean(profile?.approved);
}

async function sendTelegram(
  env: LabEnv,
  deps: LabDeps,
  text: string,
  buttonText?: string,
  buttonUrl?: string,
  moreButtons: { text: string; url: string }[] = [],
): Promise<boolean> {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) return false;
  return telegramCall(env, deps, 'sendMessage', () => ({
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: env.TELEGRAM_CHAT_ID,
      text: text.slice(0, 4000),
      ...(buttonText && buttonUrl ? { reply_markup: { inline_keyboard: [[{ text: buttonText, url: buttonUrl }, ...moreButtons]] } } : {}),
    }),
  }));
}

/**
 * 🛒 A sale notice that stands out: a bold "💰 קנייה חדשה" headline (HTML). It goes to TELEGRAM_SALES_CHAT_ID when set – a chat
 * of its own (a private channel / group with the bot), so the owner can give it its own notification sound (store/Calculate.mp3)
 * in Telegram (a bot can't pick the sound; Telegram plays the sound set for the chat). Without it → the usual chat.
 */
async function sendSaleTelegram(env: LabEnv, deps: LabDeps, html: string): Promise<boolean> {
  const chatId = env.TELEGRAM_SALES_CHAT_ID || env.TELEGRAM_CHAT_ID;
  if (!env.TELEGRAM_BOT_TOKEN || !chatId) return false;
  return telegramCall(env, deps, 'sendMessage', () => ({
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text: html.slice(0, 4000), parse_mode: 'HTML' }),
  }));
}

/**
 * One Telegram call that NEVER throws: a network error / busy (429) / server error is tried once more, and a failure
 * is written to the function log with Telegram's reason. A notice must never break the action that sent it (a purchase
 * whose credits were already added used to answer 500 when Telegram did not answer).
 */
async function telegramCall(env: LabEnv, deps: LabDeps, method: string, init: () => RequestInit): Promise<boolean> {
  let reason = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 700));
    try {
      const res = await deps.fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, init());
      if (res.ok) return true;
      const body = (await res.json().catch(() => null)) as { description?: string } | null;
      reason = `${res.status} ${body?.description ?? ''}`.trim();
      if (res.status !== 429 && res.status < 500) break; // a refusal (bad text, blocked bot…) – retrying won't help
    } catch (error) {
      reason = error instanceof Error ? error.message : String(error);
    }
  }
  console.error(`telegram ${method} failed: ${reason}`);
  return false;
}

/** A photo with a caption to the owner's Telegram (multipart upload), optionally with one row of link buttons. */
async function sendTelegramPhoto(env: LabEnv, deps: LabDeps, photo: Blob, caption: string, buttons: { text: string; url: string }[] = []): Promise<boolean> {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) return false;
  const chatId = env.TELEGRAM_CHAT_ID;
  return telegramCall(env, deps, 'sendPhoto', () => {
    const form = new FormData();
    form.append('chat_id', chatId);
    form.append('caption', caption.slice(0, 1000));
    form.append('photo', photo, 'hero.jpg');
    if (buttons.length) form.append('reply_markup', JSON.stringify({ inline_keyboard: [buttons] }));
    return { method: 'POST', body: form };
  });
}

/** Signature of a Telegram "add credits" button: user + amount + the request's time (so it works once). */
export function creditSignature(userId: string, amount: number, requestedAt: number, secret: string): string {
  return createHmac('sha256', secret).update(`credits:${userId}:${amount}:${requestedAt}`).digest('hex');
}

/** The amounts the owner can add with one tap (the owner's choice, Dec 2026: 5 / 10 / 20). */
export const CREDIT_BUTTONS = [5, 10, 20] as const;
/** Amounts of the older buttons (+14 / +30) – messages already in Telegram keep working (still once per request). */
const OLD_CREDIT_BUTTONS = [14, 30] as const;
const CREDIT_REQUEST_EVERY_MS = 60 * 60_000;

/* ---------- app config (admin page: content + settings) ---------- */

export interface CatalogItem {
  id: string;
  labelHe: string;
  labelEn: string;
  emoji: string;
}

interface CatalogList {
  added: CatalogItem[];
  hidden: string[];
}

export interface AppConfig {
  catalog: {
    animals: CatalogList;
    powers: CatalogList;
    wear: CatalogList;
    gear: CatalogList;
    /** Personality ideas are plain Hebrew phrases (hidden = the phrase itself). */
    personality: { added: string[]; hidden: string[] };
  };
  /** hall = 🏛️ the Hall of Heroes is open to everyone (off: only the owner sees it). */
  features: { story: boolean; coloring: boolean; readAloud: boolean; hall: boolean };
  limits: { imagesPerUserPerDay: number; requestsPerMinute: number };
  /** Credits per AI picture (0 = free) and the welcome gift of a new user. */
  credits: { perImage: number; signupGift: number };
  /** Short message shown at the top of the lab ('' = none). */
  announcement: string;
  /** 🎙️ Read-aloud voices (Gemini TTS): the books', and פרופסור ינשופי's for the battle questions. */
  voices: { story: string; questions: string };
}

/** Gemini TTS voices the owner may pick (src/data/ttsVoices.ts – a test keeps them equal). */
export const TTS_VOICES = [
  'Zephyr', 'Puck', 'Charon', 'Kore', 'Fenrir', 'Leda', 'Orus', 'Aoede', 'Callirrhoe', 'Autonoe',
  'Enceladus', 'Iapetus', 'Umbriel', 'Algieba', 'Despina', 'Erinome', 'Algenib', 'Rasalgethi', 'Laomedeia', 'Achernar',
  'Alnilam', 'Schedar', 'Gacrux', 'Pulcherrima', 'Achird', 'Zubenelgenubi', 'Vindemiatrix', 'Sadachbia', 'Sadaltager', 'Sulafat',
] as const;
export const DEFAULT_VOICES = { story: 'Erinome', questions: 'Sadaltager' } as const;

const MAX_ITEMS = 200;

export function defaultConfig(env: LabEnv): AppConfig {
  const empty = (): CatalogList => ({ added: [], hidden: [] });
  return {
    catalog: { animals: empty(), powers: empty(), wear: empty(), gear: empty(), personality: { added: [], hidden: [] } },
    features: { story: true, coloring: true, readAloud: true, hall: false },
    limits: { imagesPerUserPerDay: intEnv(env.MAX_IMAGES_PER_DAY, 40), requestsPerMinute: intEnv(env.MAX_REQUESTS_PER_MINUTE, 30) },
    // Gift = 5 pictures: e.g. a hero + a book of 4 pages (coloring pages are free).
    credits: { perImage: 1, signupGift: 5 },
    announcement: '',
    voices: { ...DEFAULT_VOICES },
  };
}

/** Plain short text: no control characters or angle brackets. */
const cleanText = (value: unknown, max: number) =>
    typeof value === 'string'
    ? [...value].filter((ch) => ch.charCodeAt(0) >= 32 && ch.charCodeAt(0) !== 127 && ch !== '<' && ch !== '>').join('').trim().slice(0, max)
    : '';
const cleanId = (value: unknown) => (typeof value === 'string' && /^[a-z0-9-]{1,40}$/.test(value) ? value : '');
const clampInt = (value: unknown, min: number, max: number, fallback: number) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
};
const asObject = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const asArray = (v: unknown): unknown[] => (Array.isArray(v) ? v.slice(0, MAX_ITEMS) : []);
function unique<T>(list: T[], key: (item: T) => string): T[] {
  const seen = new Set<string>();
  return list.filter((item) => {
    const k = key(item);
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** Validates untrusted config (from the admin page or the database) into a safe AppConfig. */
export function sanitizeConfig(input: unknown, env: LabEnv): AppConfig {
  const base = defaultConfig(env);
  const root = asObject(input);
  const catalog = asObject(root.catalog);
  const list = (raw: unknown): CatalogList => {
    const o = asObject(raw);
    const added = unique(
      asArray(o.added).map((item) => {
        const i = asObject(item);
        return { id: cleanId(i.id), labelHe: cleanText(i.labelHe, 40), labelEn: cleanText(i.labelEn, 120), emoji: cleanText(i.emoji, 16) };
      }),
      (i) => (i.id && i.labelHe && i.labelEn && i.emoji ? i.id : ''),
    );
    const hidden = unique(asArray(o.hidden).map(cleanId), (id) => id);
    return { added, hidden };
  };
  const phrases = (raw: unknown) => unique(asArray(raw).map((p) => cleanText(p, 60)), (p) => p);
  const personality = asObject(catalog.personality);
  const features = asObject(root.features);
  const limits = asObject(root.limits);
  const credits = asObject(root.credits);
  const flag = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
  const voice = (v: unknown, fallback: string) => ((TTS_VOICES as readonly unknown[]).includes(v) ? (v as string) : fallback);
  return {
    catalog: {
      animals: list(catalog.animals),
      powers: list(catalog.powers),
      wear: list(catalog.wear),
      gear: list(catalog.gear),
      personality: { added: phrases(personality.added), hidden: phrases(personality.hidden) },
    },
    features: {
      story: flag(features.story, base.features.story),
      coloring: flag(features.coloring, base.features.coloring),
      readAloud: flag(features.readAloud, base.features.readAloud),
      hall: flag(features.hall, base.features.hall),
    },
    limits: {
      imagesPerUserPerDay: clampInt(limits.imagesPerUserPerDay, 0, 500, base.limits.imagesPerUserPerDay),
      requestsPerMinute: clampInt(limits.requestsPerMinute, 5, 300, base.limits.requestsPerMinute),
    },
    credits: {
      perImage: clampInt(credits.perImage, 0, 20, base.credits.perImage),
      signupGift: clampInt(credits.signupGift, 0, 1000, base.credits.signupGift),
    },
    announcement: cleanText(root.announcement, 300),
    voices: { story: voice(asObject(root.voices).story, base.voices.story), questions: voice(asObject(root.voices).questions, base.voices.questions) },
  };
}

let configCache: { value: AppConfig; exp: number } | null = null;

async function loadConfig(env: LabEnv, deps: LabDeps): Promise<AppConfig> {
  if (!authReady(env)) return defaultConfig(env);
  if (configCache && configCache.exp > deps.now()) return configCache.value;
  let value = defaultConfig(env);
  try {
    const res = await rest(env, deps, 'app_config?id=eq.main&select=value');
    if (res.ok) {
      const rows = (await res.json()) as { value: unknown }[];
      if (rows[0]) value = sanitizeConfig(rows[0].value, env);
    }
  } catch {
    // keep defaults
  }
  configCache = { value, exp: deps.now() + 30_000 };
  return value;
}

/* ---------- activity log ---------- */

async function logActivity(env: LabEnv, deps: LabDeps, userId: string, kind: string, detail = ''): Promise<void> {
  if (!authReady(env)) return;
  try {
    await rest(env, deps, 'activity', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ user_id: userId, kind, detail: detail.slice(0, 200) || null }),
    });
  } catch {
    // logging never breaks the lab
  }
}

/** Service-role REST call to the database. */
function rest(env: LabEnv, deps: LabDeps, path: string, init: RequestInit = {}): Promise<Response> {
  return deps.fetch(`${supabaseUrl(env)}/rest/v1/${path}`, {
    ...init,
    headers: { ...serviceHeaders(env), ...((init.headers as Record<string, string>) ?? {}) },
  });
}

/** Calls a numeric database function (service role). null = the database could not be reached. */
async function rpcNumber(env: LabEnv, deps: LabDeps, fn: string, args: Record<string, unknown>): Promise<number | null> {
  try {
    const res = await rest(env, deps, `rpc/${fn}`, { method: 'POST', body: JSON.stringify(args) });
    if (!res.ok) return null;
    const n = Number(await res.json());
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

/** A new user's welcome credits (once – the database remembers). Checked once per user per server instance. */
const welcomeChecked = new Set<string>();

async function giveWelcomeCredits(user: SessionUser, config: AppConfig, env: LabEnv, deps: LabDeps): Promise<void> {
  if (welcomeChecked.has(user.id)) return;
  const balance = await rpcNumber(env, deps, 'grant_welcome', { uid: user.id, amount: config.credits.signupGift });
  if (balance === null) return; // try again next time
  welcomeChecked.add(user.id);
  if (balance >= 0) await logActivity(env, deps, user.id, 'credits', `+${config.credits.signupGift} מתנת הצטרפות · יתרה ${balance}`);
}

async function creditsOf(user: SessionUser, env: LabEnv, deps: LabDeps): Promise<number | null> {
  return (await creditState(user, env, deps)).credits;
}

/**
 * The balance + owner gifts the user has not seen yet. The gift column comes from a later migration: if it is not
 * there yet, the balance is read without it (gift 0), so nothing breaks before the migration is run.
 */
async function creditState(user: SessionUser, env: LabEnv, deps: LabDeps): Promise<{ credits: number | null; gift: number }> {
  try {
    const res = await rest(env, deps, `profiles?id=eq.${encodeURIComponent(user.id)}&select=credits,credit_gift`);
    if (res.ok) {
      const row = ((await res.json()) as { credits?: unknown; credit_gift?: unknown }[])[0];
      const gift = Number(row?.credit_gift);
      return { credits: typeof row?.credits === 'number' ? row.credits : null, gift: Number.isFinite(gift) && gift > 0 ? gift : 0 };
    }
  } catch {
    // fall back below
  }
  const profile = await loadProfile(user.id, env, deps);
  return { credits: typeof profile?.credits === 'number' ? profile.credits : null, gift: 0 };
}

/** The owner gave credits: remembered on the profile until the user's app shows the notice. Never fails a grant. */
async function noteCreditGift(userId: string, amount: number, env: LabEnv, deps: LabDeps): Promise<void> {
  if (amount > 0) await rpcNumber(env, deps, 'note_credit_gift', { uid: userId, amount });
}

const isAdminUser = (user: SessionUser | null, env: LabEnv) =>
  Boolean(user?.google && env.ADMIN_EMAIL && user.email && user.email.toLowerCase() === env.ADMIN_EMAIL.trim().toLowerCase());

/* ---------- limits (memory of one server instance) ---------- */
const minuteHits = new Map<string, number[]>();
const imagesPerDay = new Map<string, number>();
const userImages = new Map<string, number>();
const lastVisit = new Map<string, number>();
/** When the owner was last told that Google refuses the key (budget / billing / key) – at most once an hour. */
let lastGoogleAlert = 0;
const GOOGLE_ALERT_EVERY_MS = 60 * 60_000;

/**
 * A Google refusal that is about the ACCOUNT (no budget / billing off / prepaid credits used up / bad key), not a
 * busy moment: every child gets "the lab is busy" until the owner fixes it. Per-minute rate limits are not counted.
 */
export function isGoogleAccountProblem(status: number, body: string): boolean {
  if (status === 401 || status === 402 || status === 403) return true;
  if (status === 400) return /billing|API_KEY_INVALID|API key not valid|API key expired/i.test(body);
  // Every Google 429 says "check your plan and billing details" – even a per-minute one – so "billing" alone is not enough.
  if (status === 429) return /prepa(id|y)|credits|spend|budget|per ?day|limit: ?0\b/i.test(body);
  return false;
}

/** Tells the owner on Telegram that Google refuses the AI calls (at most once an hour; failures ignored). */
async function alertGoogleRefused(env: LabEnv, deps: LabDeps, status: number, body: string): Promise<void> {
  const now = deps.now();
  if (lastGoogleAlert && now - lastGoogleAlert < GOOGLE_ALERT_EVERY_MS) return;
  lastGoogleAlert = now;
  let said = body;
  try {
    said = String((JSON.parse(body) as { error?: { message?: unknown } }).error?.message ?? body);
  } catch {
    // not JSON – the raw text
  }
  if (env.GEMINI_API_KEY) said = said.split(env.GEMINI_API_KEY).join('***');
  const text = [
    `🚨 גוגל מסרבת לבקשות ה-AI של המעבדה (HTTP ${status})`,
    'כנראה נגמר התקציב / הקרדיט בחשבון Google AI, החיוב כבוי או שהמפתח לא תקין.',
    'עד שזה יתוקן הילדים רואים "המעבדה עמוסה" ולא יכולים ליצור גיבורים, ספרים ודפי צביעה (הקרדיטים שלהם מוחזרים).',
    `מה גוגל כתבה: ${said.replace(/\s+/g, ' ').trim().slice(0, 300)}`,
    'לבדיקה: https://aistudio.google.com/usage',
  ].join('\n');
  await sendTelegram(env, deps, text).catch(() => false);
}

export function resetLabState(): void {
  lastGoogleAlert = 0;
  minuteHits.clear();
  imagesPerDay.clear();
  userImages.clear();
  lastVisit.clear();
  creationNotices.hero.clear();
  creationNotices.story.clear();
  reportHits.clear();
  hallSends.clear();
  closedWeeks.clear();
  errorHits.clear();
  purchaseHits.clear();
  playToken = null;
  errorAlerts.clear();
  errorAlertDay = { day: '', count: 0 };
  funnelSeen.clear();
  welcomeChecked.clear();
  sessionCache.clear();
  approvedCache.clear();
  configCache = null;
}

function overMinuteLimit(key: string, now: number, limit: number): boolean {
  const recent = (minuteHits.get(key) ?? []).filter((t) => now - t < 60_000);
  recent.push(now);
  minuteHits.set(key, recent);
  return recent.length > limit;
}

function takeImage(now: number, limit: number): boolean {
  const day = new Date(now).toISOString().slice(0, 10);
  const used = imagesPerDay.get(day) ?? 0;
  if (used >= limit) return false;
  imagesPerDay.clear();
  imagesPerDay.set(day, used + 1);
  return true;
}

/** Pictures this user made today: from the activity log (all server instances), memory as a fallback. */
async function userImagesToday(userId: string, env: LabEnv, deps: LabDeps): Promise<number> {
  const memKey = `${new Date(deps.now()).toISOString().slice(0, 10)}:${userId}`;
  try {
    const res = await rest(env, deps, 'rpc/images_today', { method: 'POST', body: JSON.stringify({ uid: userId }) });
    if (res.ok) return Number(await res.json()) || 0;
  } catch {
    // fall through
  }
  return userImages.get(memKey) ?? 0;
}

const intEnv = (value: string | undefined, fallback: number) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
};

/**
 * A picture request (costs credits, counts toward the daily cap). The configured image model ALWAYS counts – newer
 * names ("gemini-nano-banana-3") have no "image" in them, and leaving out responseModalities must not draw for free.
 */
export const isImageRequest = (model: string, body: Record<string, unknown>, imageModel?: string) => {
  const modalities = (body.generationConfig as { responseModalities?: unknown } | undefined)?.responseModalities;
  return model === imageModel || /image|banana/i.test(model) || (Array.isArray(modalities) && modalities.includes('IMAGE'));
};

/** The coloring-page sentence – kept equal to COLORING_PAGE_ANCHOR in src/services/promptBuilder.ts (a test checks). */
export const COLORING_ANCHOR =
  'clean black outlines of medium even thickness, closed shapes, pure white fills, no shading, no gray, no hatching, no gradients, no solid black areas, no text, no frame, white background, kid-friendly';

/**
 * A coloring page (FREE – the owner's decision): the hero picture traced into black-and-white line art, i.e. a picture
 * request that carries the coloring-page sentence AND a reference picture. Hard to misuse – the sentence asks for
 * line art only – and it still counts toward the daily picture cap.
 */
export const isColoringRequest = (body: Record<string, unknown>) => {
  const contents = JSON.stringify(body.contents ?? []);
  return contents.includes(COLORING_ANCHOR) && /"inline_?[dD]ata"/.test(contents);
};

/* ---------- actions ---------- */

async function status(request: Request, env: LabEnv, deps: LabDeps): Promise<Response> {
  const user = await sessionUser(request, env, deps);
  const approved = user ? await isApproved(user, env, deps) : false;
  return json(200, { ai: Boolean(env.GEMINI_API_KEY), auth: authReady(env), open: !authReady(env), signedIn: Boolean(user), approved });
}

async function requestAccess(request: Request, env: LabEnv, deps: LabDeps): Promise<Response> {
  const user = await sessionUser(request, env, deps);
  if (!user) return json(401, { error: 'sign in first' });
  let profile = await loadProfile(user.id, env, deps);
  if (!profile) {
    await createProfile(user, env, deps); // the database trigger normally does this
    profile = { approved: false, notified_at: null, email: user.email, name: user.name };
  }
  if (profile.approved) return json(200, { approved: true });

  // The owner is approved automatically.
  if (isAdminUser(user, env)) {
    await updateProfile(user.id, { approved: true }, env, deps);
    return json(200, { approved: true });
  }

  // Blocked by the owner → stays out (the owner can let them back in from the admin page).
  if (profile.blocked) return json(200, { approved: false });

  // Email + password accounts (not Google) wait for the owner's approval on the admin page – one notice.
  if (!user.google) {
    if (!profile.notified_at && (await updateProfile(user.id, { notified_at: new Date(deps.now()).toISOString() }, env, deps))) {
      await logActivity(env, deps, user.id, 'access', `חשבון מייל מחכה לאישור · ${user.email}`);
      await sendTelegram(env, deps, `🔑 חשבון מייל (לא Google) מחכה לאישור בדף הניהול
👤 ${user.name}
✉️ ${user.email}`);
    }
    return json(200, { approved: false });
  }

  // Everyone else gets in right away (the owner's decision) – the owner just gets a notice, once.
  const firstTime = !profile.notified_at;
  if (!(await updateProfile(user.id, { approved: true, ...(firstTime ? { notified_at: new Date(deps.now()).toISOString() } : {}) }, env, deps))) {
    return json(502, { error: 'could not save' });
  }
  approvedCache.delete(user.id);
  if (firstTime) {
    const source = cleanSource((await readJsonBody(request))?.source);
    await logActivity(env, deps, user.id, 'approved', `משתמש חדש · ${user.name} · ${user.email}${source ? ` · 📣 ${source}` : ''}`);
    if (source) await logActivity(env, deps, user.id, 'source', source);
    // Just a notice (no buttons) – blocking, if ever needed, is done on the admin page.
    await sendTelegram(
      env,
      deps,
      `🧪 משתמש חדש נכנס למעבדת גיבורי-העל\n👤 ${user.name}\n✉️ ${user.email}${source ? `\n📣 הגיע/ה מ: ${SOURCE_LABELS[source] ?? source}` : ''}`,
    );
  }
  return json(200, { approved: true });
}

/** 📣 A link's ?src= (src/services/source.ts cleanSource – keep the two equal): a-z 0-9 - _, at most 32. */
export function cleanSource(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const value = raw.trim().toLowerCase();
  return /^[a-z0-9_-]{1,32}$/.test(value) ? value : null;
}

const SOURCE_LABELS: Record<string, string> = {
  'share-hero': '📤 שיתוף גיבור',
  'share-book': '📤 שיתוף ספר',
  'share-coloring': '📤 שיתוף דף צביעה',
};

/** New users per source (most first). Each user counts once – under the first source logged for them. */
export function sourceCounts(rows: readonly { user_id: string | null; detail: string | null }[]): { source: string; users: number }[] {
  const firstOf = new Map<string, string>();
  for (const r of rows) if (r.user_id && r.detail && !firstOf.has(r.user_id)) firstOf.set(r.user_id, r.detail);
  const counts = new Map<string, number>();
  for (const source of firstOf.values()) counts.set(source, (counts.get(source) ?? 0) + 1);
  return [...counts].map(([source, users]) => ({ source, users })).sort((a, b) => b.users - a.users || a.source.localeCompare(b.source));
}

async function approve(request: Request, env: LabEnv, deps: LabDeps): Promise<Response> {
  const url = new URL(request.url);
  const userId = url.searchParams.get('user') ?? '';
  const sig = url.searchParams.get('sig') ?? '';
  if (!userId || !env.APPROVE_SECRET || !authReady(env) || !safeEqual(sig, approveSignature(userId, env.APPROVE_SECRET))) {
    return html(403, '⛔ קישור לא תקין', 'אפשר לאשר רק מהכפתור בהודעת הטלגרם.');
  }
  const profile = await loadProfile(userId, env, deps);
  if (!profile) return html(404, '🤔 משתמש לא נמצא', 'ייתכן שהחשבון נמחק.');
  if (!profile.approved && !(await updateProfile(userId, { approved: true, blocked: false }, env, deps))) {
    return html(500, '😕 משהו השתבש', 'נסו ללחוץ שוב בעוד רגע.');
  }
  if (!profile.approved) await logActivity(env, deps, userId, 'approved', 'טלגרם');
  return html(200, '✅ אושר!', `${profile.name || profile.email || 'המשתמש'} יכול עכשיו להיכנס למעבדה.`);
}

async function generate(request: Request, env: LabEnv, deps: LabDeps): Promise<Response> {
  if (!env.GEMINI_API_KEY) return json(503, { error: 'AI is not configured on the server' });
  // Open mode: accounts not set up yet → everyone may use the AI (tighter limits below).
  const open = !authReady(env);
  const user = open ? null : await sessionUser(request, env, deps);
  if (!open) {
    if (!user) return json(401, { error: 'sign in first' });
    if (!(await isApproved(user, env, deps))) return json(403, { error: 'waiting for approval' });
  }
  const visitor = user?.id ?? `ip:${request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local'}`;
  const config = await loadConfig(env, deps);

  const url = new URL(request.url);
  const model = url.searchParams.get('model') ?? '';
  const method = url.searchParams.get('method') ?? 'generateContent';
  if (method !== 'generateContent' || !allowedModels(env).has(model)) return json(400, { error: 'model or method not allowed' });
  const perMinute = open ? intEnv(env.MAX_REQUESTS_PER_MINUTE, 30) : config.limits.requestsPerMinute;
  if (overMinuteLimit(visitor, deps.now(), perMinute)) return json(429, { error: 'too many requests, try again in a minute' });

  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) return json(413, { error: 'request too large' });
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return json(400, { error: 'invalid JSON' });
  }
  if (typeof parsed !== 'object' || parsed === null || !Array.isArray((parsed as { contents?: unknown }).contents)) {
    return json(400, { error: 'contents required' });
  }
  const source = parsed as Record<string, unknown>;
  const body = Object.fromEntries(ALLOWED_FIELDS.filter((k) => k in source).map((k) => [k, source[k]]));
  const image = isImageRequest(model, body, env.VITE_GEMINI_IMAGE_MODEL);
  // A picture with a key (one page of a book / one hero): drawn and paid for only once. A request again with the same
  // key (the app was closed or lost the answer, and goes on later) gets the kept picture – free, not counted again.
  const pictureKey = image && user ? cleanPictureKey(request.headers.get('x-picture-key')) : null;
  let claimed = false;
  if (user && pictureKey) {
    const kept = await keptOrClaim(user.id, pictureKey, env, deps);
    if (kept instanceof Response) return kept;
    claimed = kept;
  }
  const unclaim = async () => {
    if (claimed && user && pictureKey) await dropKeptPicture(user.id, pictureKey, env, deps);
  };
  if (image && open && !takeImage(deps.now(), intEnv(env.MAX_IMAGES_PER_DAY_OPEN, 20))) {
    return json(429, { error: 'daily picture limit reached' });
  }
  if (image && user && (await userImagesToday(user.id, env, deps)) >= config.limits.imagesPerUserPerDay) {
    await unclaim();
    return json(429, { error: 'daily picture limit reached' });
  }
  // Credits: pay first (atomic), give back if the picture is not drawn.
  const price = image && user && !isColoringRequest(body) ? config.credits.perImage : 0;
  let creditsLeft: number | null = null;
  if (user && price > 0) {
    creditsLeft = await rpcNumber(env, deps, 'spend_credits', { uid: user.id, amount: price });
    if (creditsLeft === null || creditsLeft < 0) await unclaim();
    if (creditsLeft === null) return json(503, { error: 'credits are unavailable, try again soon' });
    if (creditsLeft < 0) return json(402, { error: 'not enough credits', credits: await creditsOf(user, env, deps), price });
  }
  const refund = async () => {
    if (user && price > 0) creditsLeft = await rpcNumber(env, deps, 'add_credits', { uid: user.id, amount: price });
  };

  try {
    const upstream = await deps.fetch(`${GOOGLE}/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
    const text = await upstream.text();
    const drawn = upstream.ok && /"inlineData"|"inline_data"/.test(text);
    // A "successful" image response without a picture also gets its credits back.
    if (!upstream.ok || (price > 0 && !drawn)) await refund();
    // Kept even if the app is gone by now: it gets the picture when it asks again with the same key.
    if (claimed && user && pictureKey) {
      if (drawn) await keepPicture(user.id, pictureKey, text, env, deps);
      else await unclaim();
    }
    if (!upstream.ok && isGoogleAccountProblem(upstream.status, text)) await alertGoogleRefused(env, deps, upstream.status, text);
    if (upstream.ok && user) {
      const kind = image ? 'ai-image' : /tts/i.test(model) ? 'ai-speech' : 'ai-text';
      if (image) {
        const memKey = `${new Date(deps.now()).toISOString().slice(0, 10)}:${user.id}`;
        userImages.set(memKey, (userImages.get(memKey) ?? 0) + 1);
      }
      await logActivity(env, deps, user.id, kind, model);
    }
    return new Response(text, {
      status: upstream.status,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
        ...(creditsLeft !== null ? { 'X-Credits-Left': String(creditsLeft) } : {}),
      },
    });
  } catch {
    await refund();
    await unclaim();
    return json(504, { error: 'AI took too long' });
  }
}

/* ---------- kept pictures: a picture is paid for once, even if the app was closed while it was drawn ---------- */

/** A book page / hero picture key from the app ("<job id>-<page>"); anything else = no key. */
export function cleanPictureKey(raw: string | null): string | null {
  return raw && /^[A-Za-z0-9_-]{8,80}$/.test(raw) ? raw : null;
}

/** Kept pictures are needed only until the app comes back; older ones are deleted. */
export const KEPT_PICTURE_MS = 24 * 60 * 60_000;
/** How long a second request waits for the same picture that is still being drawn (under maxDuration 60 s). */
const KEPT_WAIT_MS = 45_000;
const KEPT_POLL_MS = 2_500;
/** A "drawing" mark older than this belongs to a request that died – the picture is drawn again. */
const KEPT_STALE_MS = UPSTREAM_TIMEOUT_MS + 20_000;

interface KeptRow {
  status: 'drawing' | 'done';
  response: string | null;
  created_at: string;
}

const keptPath = (userId: string, key: string) => `kept_pictures?user_id=eq.${userId}&key=eq.${encodeURIComponent(key)}`;

/**
 * The kept picture (→ the response to send, free), or a claim to draw it (true), or false = no kept pictures (the table
 * is missing / the database is out – draw as before). A picture still being drawn by an earlier request is waited for.
 */
async function keptOrClaim(userId: string, key: string, env: LabEnv, deps: LabDeps): Promise<Response | boolean> {
  const deadline = deps.now() + KEPT_WAIT_MS;
  for (;;) {
    let row: KeptRow | undefined;
    try {
      const res = await rest(env, deps, `${keptPath(userId, key)}&select=status,response,created_at`);
      if (!res.ok) return false;
      row = ((await res.json()) as KeptRow[])[0];
    } catch {
      return false;
    }
    if (row?.status === 'done' && row.response) {
      return new Response(row.response, { status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Picture-Kept': '1' } });
    }
    if (row && deps.now() - Date.parse(row.created_at) > KEPT_STALE_MS) {
      await dropKeptPicture(userId, key, env, deps);
      row = undefined;
    }
    if (!row) {
      try {
        const res = await rest(env, deps, 'kept_pictures', {
          method: 'POST',
          headers: { Prefer: 'resolution=ignore-duplicates,return=representation' },
          body: JSON.stringify({ user_id: userId, key, status: 'drawing' }),
        });
        if (!res.ok) return false;
        const inserted = (await res.json()) as unknown[];
        if (inserted.length > 0) {
          await cleanOldKeptPictures(env, deps);
          return true;
        }
      } catch {
        return false;
      }
      continue; // another request claimed it a moment ago → wait for its picture
    }
    if (deps.now() >= deadline) return json(503, { error: 'the picture is still being drawn, try again' });
    await pause(deps, KEPT_POLL_MS);
  }
}

async function keepPicture(userId: string, key: string, response: string, env: LabEnv, deps: LabDeps): Promise<void> {
  try {
    await rest(env, deps, keptPath(userId, key), {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ status: 'done', response }),
    });
  } catch {
    // not kept: asking again draws (and pays for) it again, as before
  }
}

async function dropKeptPicture(userId: string, key: string, env: LabEnv, deps: LabDeps): Promise<void> {
  try {
    await rest(env, deps, keptPath(userId, key), { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
  } catch {
    // an old mark is cleaned up later
  }
}

async function cleanOldKeptPictures(env: LabEnv, deps: LabDeps): Promise<void> {
  try {
    const before = new Date(deps.now() - KEPT_PICTURE_MS).toISOString();
    await rest(env, deps, `kept_pictures?created_at=lt.${encodeURIComponent(before)}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
  } catch {
    // tried again with the next picture
  }
}

/** The app saved the book / hero: its kept pictures are not needed any more (keys "<job>" or "<job>-<page>"). */
async function keptDone(request: Request, env: LabEnv, deps: LabDeps): Promise<Response> {
  if (!authReady(env)) return json(200, { ok: true });
  const user = await sessionUser(request, env, deps);
  if (!user) return json(401, { error: 'sign in first' });
  const body = await readJsonBody(request);
  const job = cleanPictureKey(typeof body?.job === 'string' ? body.job : null);
  if (!job) return json(400, { error: 'job required' });
  try {
    await rest(env, deps, `kept_pictures?user_id=eq.${user.id}&or=(key.eq.${job},key.like.${job}-*)`, {
      method: 'DELETE',
      headers: { Prefer: 'return=minimal' },
    });
  } catch {
    // deleted with the old ones within a day
  }
  return json(200, { ok: true });
}

/* ---------- app config for everyone + the owner's admin page ---------- */

async function getConfig(request: Request, env: LabEnv, deps: LabDeps): Promise<Response> {
  const user = await sessionUser(request, env, deps);
  // Two independent lines at once (every database step is a round trip, and the lab waits for this answer):
  // config → welcome gift → balance (the gift first, so a new user's first balance already has it), and the visit log
  // + Telegram notice beside it.
  const [{ config, state }, crown] = await Promise.all([
    (async () => {
      const config = await loadConfig(env, deps);
      if (user) await giveWelcomeCredits(user, config, env, deps);
      const state = user ? await creditState(user, env, deps) : { credits: null, gift: 0 };
      return { config, state };
    })(),
    user ? wearsCrown(user.id, env, deps) : false,
    user ? noteVisit(user, env, deps).catch(() => undefined) : undefined,
  ]);
  // billing: the server can verify Google Play purchases – only then does the Play app show "🛒 buy credits".
  return json(200, { config, admin: isAdminUser(user, env), credits: state.credits, gift: state.gift, billing: Boolean(user && playServiceAccount(env)), crown });
}

const VISIT_EVERY_MS = 30 * 60_000;

/**
 * An approved user entered the lab: logged + a Telegram notice to the owner – at most once per 30 minutes per user
 * (checked in the activity log, so it holds across server instances; memory saves the lookups). The owner's own
 * visits are logged but not reported.
 */
async function noteVisit(user: SessionUser, env: LabEnv, deps: LabDeps): Promise<void> {
  const last = lastVisit.get(user.id);
  if (last !== undefined && last > deps.now() - VISIT_EVERY_MS) return;
  if (!(await isApproved(user, env, deps))) return;
  lastVisit.set(user.id, deps.now());
  try {
    const res = await rest(env, deps, `activity?user_id=eq.${encodeURIComponent(user.id)}&kind=eq.visit&select=created_at&order=id.desc&limit=1`);
    if (res.ok) {
      const rows = (await res.json()) as { created_at: string }[];
      if (rows[0] && Date.parse(rows[0].created_at) > deps.now() - VISIT_EVERY_MS) return;
    }
  } catch {
    // unknown → treat as a new visit
  }
  await logActivity(env, deps, user.id, 'visit');
  if (!isAdminUser(user, env)) await sendTelegram(env, deps, `👋 ${user.name} נכנס/ה למעבדה\n✉️ ${user.email}`);
}

/** A hero picture the client may send for the notice: JPEG / PNG / WebP, at most ~1.5 MB. */
function decodeHeroPicture(dataUrl: unknown): Blob | null {
  if (typeof dataUrl !== 'string') return null;
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!m || m[2].length > 2_000_000) return null;
  return new Blob([Buffer.from(m[2], 'base64')], { type: `image/${m[1]}` });
}

/** Recent hero / book notices per user (rate limits). */
const creationNotices = { hero: new Map<string, number[]>(), story: new Map<string, number[]>() };

/**
 * A new hero / book → its picture + a caption on the owner's Telegram (the owner's own creations are not reported).
 * Approved users only; at most 3 a minute and 40 a day per user, for heroes and books separately.
 */
async function creationNotice(
  kind: keyof typeof creationNotices,
  request: Request,
  env: LabEnv,
  deps: LabDeps,
  captionOf: (user: SessionUser, body: Record<string, unknown>) => string,
): Promise<Response> {
  const user = await sessionUser(request, env, deps);
  if (!user) return json(401, { error: 'sign in first' });
  if (!(await isApproved(user, env, deps))) return json(403, { error: 'waiting for approval' });
  if (isAdminUser(user, env)) return json(200, { sent: false });
  const now = deps.now();
  const notices = creationNotices[kind];
  const recent = (notices.get(user.id) ?? []).filter((t) => now - t < 24 * 60 * 60_000);
  if (recent.filter((t) => now - t < 60_000).length >= 3 || recent.length >= 40) return json(429, { error: 'too many' });
  notices.set(user.id, [...recent, now]);

  const raw = await request.text();
  if (raw.length > 2_500_000) return json(413, { error: 'too large' });
  let body: Record<string, unknown>;
  try {
    body = asObject(JSON.parse(raw));
  } catch {
    return json(400, { error: 'invalid JSON' });
  }
  const caption = captionOf(user, body);
  const photo = decodeHeroPicture(body.image);
  const sent = photo ? await sendTelegramPhoto(env, deps, photo, caption) : await sendTelegram(env, deps, caption);
  return json(200, { sent });
}

/** A new hero → its picture on the owner's Telegram. */
const heroCreated = (request: Request, env: LabEnv, deps: LabDeps) =>
  creationNotice('hero', request, env, deps, (user, body) => {
    const name = cleanText(body.name, 40) || 'גיבור חדש';
    const animals = cleanText(body.animals, 80);
    return `🦸 ${user.name} ${body.redraw === true ? 'צייר/ה מחדש את' : 'יצר/ה גיבור חדש:'} ${name}${animals ? `\n${animals}` : ''}`;
  });

/** A new book → one of its pictures with the title, the heroes and the length on the owner's Telegram. */
const storyCreated = (request: Request, env: LabEnv, deps: LabDeps) =>
  creationNotice('story', request, env, deps, (user, body) => {
    const title = cleanText(body.title, 80) || 'ספר חדש';
    const heroes = [cleanText(body.hero, 40), cleanText(body.friend, 40)].filter(Boolean).join(' 🤝 ');
    const pages = Math.round(Number(body.pages));
    const details = [heroes && `🦸 ${heroes}`, pages > 0 && pages <= 50 && `📄 ${pages} עמודים`].filter(Boolean);
    return `📖 ${user.name} יצר/ה ספר חדש: ${title}${details.length ? `\n${details.join(' · ')}` : ''}`;
  });

export const REPORT_REASONS: Record<string, string> = {
  scary: '😱 מפחיד',
  inappropriate: '🙈 לא מתאים לילדים',
  wrong: '🤔 משהו לא בסדר בתוכן',
  other: '✏️ אחר',
};
const REPORT_WHAT: Record<string, string> = { hero: '🦸 ציור גיבור', story: '📖 ספר', coloring: '🖍️ דף צביעה', hall: '🏛️ גיבור בהיכל הגיבורים' };
const reportHits = new Map<string, number[]>();

/**
 * 🚩 Report AI content (Google Play rule for AI apps): the picture + reason to the owner's Telegram.
 * Signed-in users (any account – a parent may report even when blocked); open mode: by IP. At most 10 an hour.
 */
async function report(request: Request, env: LabEnv, deps: LabDeps): Promise<Response> {
  const open = !authReady(env);
  const user = open ? null : await sessionUser(request, env, deps);
  if (!open && !user) return json(401, { error: 'sign in first' });
  const who = user?.id ?? `ip:${request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local'}`;
  const now = deps.now();
  const recent = (reportHits.get(who) ?? []).filter((t) => now - t < 60 * 60_000);
  if (recent.length >= 10) return json(429, { error: 'too many' });
  reportHits.set(who, [...recent, now]);

  const raw = await request.text();
  if (raw.length > 2_500_000) return json(413, { error: 'too large' });
  let body: Record<string, unknown>;
  try {
    body = asObject(JSON.parse(raw));
  } catch {
    return json(400, { error: 'invalid JSON' });
  }
  const what = REPORT_WHAT[String(body.what)] ?? REPORT_WHAT.hero;
  const reason = REPORT_REASONS[String(body.reason)] ?? REPORT_REASONS.other;
  const name = cleanText(body.name, 60);
  const note = cleanText(body.note, 300);
  const page = clampInt(body.page, 0, 100, 0);
  // A hall entry: its own picture from the hall + a "🗑️ take it out of the hall" button.
  const hallExtras = body.what === 'hall' && !open ? await hallReportExtras(String(body.entry ?? ''), new URL(request.url).origin, env, deps) : null;
  const caption =
    `🚩 דיווח על תוכן
${what}${name ? `: ${name}` : ''}${page ? ` · עמוד ${page}` : ''}
סיבה: ${reason}` +
    `${hallExtras ? `
${hallExtras.line}` : ''}` +
    `${note ? `
💬 ${note}` : ''}
👤 ${user ? `${user.name} · ${user.email}` : 'אורח/ת'}`;
  const photo = hallExtras?.photo ?? decodeHeroPicture(body.image);
  const buttons = hallExtras?.buttons ?? [];
  const sent = photo
    ? await sendTelegramPhoto(env, deps, photo, caption, buttons)
    : await sendTelegram(env, deps, caption, buttons[0]?.text, buttons[0]?.url);
  if (user) await logActivity(env, deps, user.id, 'report', `🚩 ${what}${name ? ` · ${name}` : ''} · ${reason}`);
  return json(200, { sent });
}

/* ---------- 🏛️ Hall of Heroes (a shared hall: one hero a week per child, every entry approved by the owner) ---------- */

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * The hall's week starts on Friday at 12:00 Israel time (the owner's decision); its key = that Friday's date
 * (YYYY-MM-DD, Israel calendar). Summer / winter time is handled by the Asia/Jerusalem time zone.
 */
export function hallWeek(now: number): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', hourCycle: 'h23', weekday: 'short' })
      .formatToParts(new Date(now))
      .map((p) => [p.type, p.value]),
  );
  let back = (WEEKDAYS.indexOf(parts.weekday) - 5 + 7) % 7;
  if (back === 0 && Number(parts.hour) < 12) back = 7;
  return new Date(Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day) - back)).toISOString().slice(0, 10);
}

/** What the hall shows of a hero (its own copy, made when it is sent): name, the two animals, powers, language. */
export interface HallHero {
  name: string;
  animals: { id: string; emoji: string; nameHe: string; nameEn?: string }[];
  powers: string[];
  lang: 'he' | 'en';
}

/** Validates the hero the app sent (untrusted). null = not a hero. */
export function cleanHallHero(raw: unknown): HallHero | null {
  const o = asObject(raw);
  const name = cleanText(o.name, 40);
  const animals = asArray(o.animals)
    .slice(0, 2)
    .map((a) => {
      const i = asObject(a);
      const id = typeof i.id === 'string' && /^[a-z0-9-]{1,40}$/.test(i.id) ? i.id : 'custom';
      const nameEn = cleanText(i.nameEn, 60);
      return { id, emoji: cleanText(i.emoji, 16), nameHe: cleanText(i.nameHe, 30), ...(nameEn ? { nameEn } : {}) };
    });
  if (!name || animals.length !== 2 || animals.some((a) => !a.emoji || !a.nameHe)) return null;
  const powers = asArray(o.powers).map((p) => cleanText(p, 40)).filter(Boolean).slice(0, 3);
  return { name, animals, powers, lang: o.lang === 'en' ? 'en' : 'he' };
}

interface HallRow {
  id: string;
  /** null = a 🧪 lab hero (HALL_LAB) */
  user_id: string | null;
  hero_id: string;
  status: 'pending' | 'approved' | 'rejected' | 'removed';
  hero: HallHero;
  nickname: string;
  emoji: string;
  submitted_at: string;
  picture?: string;
  duels?: number;
  wins?: number;
}

/**
 * 🧪 LAB HEROES: up to HALL_LAB_MAX heroes the owner adds on the admin page so the hall is alive from day one (few
 * children yet). Kept in hall_entries with week = HALL_LAB and no user: shown every week and drawn into duels like any
 * hero, but they can NEVER win (closeHallWeek looks at this week's children's heroes only); their duels / wins start
 * again when a week closes. Shown by the OWNER's own nickname + emoji (their "🧑‍🔬 my profile" – copied onto the rows
 * when one is added and refreshed whenever the admin hall tab opens; the owner's decision, Dec 2026); a lab hero with
 * no nickname yet is shown "by פרופסור ינשופי" (`house`).
 */
export const HALL_LAB = 'lab';

/** The owner's nickname + emoji for their lab heroes ('' / 🦉 = none yet → the app shows פרופסור ינשופי). */
async function ownerHallName(ownerId: string, env: LabEnv, deps: LabDeps): Promise<{ nickname: string; emoji: string }> {
  try {
    const res = await rest(env, deps, `lab_profiles?user_id=eq.${encodeURIComponent(ownerId)}&select=data`);
    const data = res.ok ? asObject(((await res.json()) as { data?: unknown }[])[0]?.data) : {};
    const nickname = cleanText(data.name, 16);
    return nickname ? { nickname, emoji: cleanText(data.emoji, 16) || '🧑‍🔬' } : { nickname: '', emoji: '🦉' };
  } catch {
    return { nickname: '', emoji: '🦉' };
  }
}
export const HALL_LAB_MAX = 4;
/** This week's heroes + the lab heroes (a PostgREST filter). */
const hallWeekFilter = (week: string) => `week=in.(${week},${HALL_LAB})`;

/** A hall entry as a child sees it: never the user id – only whether it is their own, or a lab hero. */
const hallEntryView = (row: HallRow, userId: string) => ({
  id: row.id,
  hero: row.hero,
  nickname: row.nickname,
  emoji: row.emoji,
  picture: hallPictureUrl(row),
  mine: Boolean(row.user_id) && row.user_id === userId,
  ...(row.user_id ? {} : { house: true }),
});

export const HALL_DECISIONS = ['approve', 'reject', 'remove'] as const;
type HallDecision = (typeof HALL_DECISIONS)[number];

/** Signature of a hall button: the entry + the time it was sent (a replaced hero's old buttons do nothing) + the decision. */
export function hallSignature(entryId: string, submittedAt: number, decision: string, secret: string): string {
  return createHmac('sha256', secret).update(`hall:${entryId}:${submittedAt}:${decision}`).digest('hex');
}

const hallLink = (origin: string, row: Pick<HallRow, 'id' | 'submitted_at'>, decision: HallDecision, secret: string) => {
  const t = Date.parse(row.submitted_at);
  return `${origin}/api/lab?action=hall-review&entry=${row.id}&t=${t}&d=${decision}&sig=${hallSignature(row.id, t, decision, secret)}`;
};

const hallPictureUrl = (row: Pick<HallRow, 'id' | 'submitted_at'>) => `/api/lab?action=hall-picture&id=${row.id}&v=${Date.parse(row.submitted_at)}`;
const hallAnimals = (hero: HallHero) => hero.animals.map((a) => `${a.emoji} ${a.nameHe}`).join(' + ');

/** Sends to the hall per user (memory of one server instance): at most 6 an hour. */
const hallSends = new Map<string, number[]>();

/** The child's hall this week: approved entries in a random order (no user ids) + their own entry, if any. */
async function hall(request: Request, env: LabEnv, deps: LabDeps): Promise<Response> {
  const user = await sessionUser(request, env, deps);
  if (!user) return json(401, { error: 'sign in first' });
  if (!(await isApproved(user, env, deps))) return json(403, { error: 'waiting for approval' });
  const week = hallWeek(deps.now());
  // The first visit after Friday 12:00 closes last week (a backup for the cron); never in the way of the hall.
  await closeHallWeek(new URL(request.url).origin, env, deps).catch(() => undefined);
  const fields = 'id,user_id,hero_id,status,hero,nickname,emoji,submitted_at,duels,wins';
  const [listRes, mineRes] = await Promise.all([
    rest(env, deps, `hall_entries?${hallWeekFilter(week)}&status=eq.approved&select=${fields}&order=submitted_at.desc&limit=300`),
    rest(env, deps, `hall_entries?week=eq.${week}&user_id=eq.${encodeURIComponent(user.id)}&select=${fields}&limit=1`),
  ]);
  if (!listRes.ok || !mineRes.ok) return json(503, { error: 'the hall is not ready' });
  const rows = (await listRes.json()) as HallRow[];
  const mine = ((await mineRes.json()) as HallRow[])[0];
  const champion = await hallChampion(user.id, env, deps).catch(() => null);
  // A fresh random order every visit: no hero is always first.
  // Lab heroes after the children's.
  const order = rows.map((row) => ({ row, key: Math.random() + (row.user_id ? 0 : 1) })).sort((a, b) => a.key - b.key);
  return json(200, {
    week,
    champion,
    entries: order.map(({ row }) => hallEntryView(row, user.id)),
    mine: mine
      ? {
          id: mine.id,
          heroId: mine.hero_id,
          status: mine.status,
          hero: mine.hero,
          picture: mine.status === 'approved' ? hallPictureUrl(mine) : null,
          duels: mine.duels ?? 0,
          wins: mine.wins ?? 0,
        }
      : null,
  });
}

/** An approved entry's picture (an <img> can't send the session, and the id is a random UUID). Cached by the CDN. */
async function hallPicture(request: Request, env: LabEnv, deps: LabDeps): Promise<Response> {
  const id = uuidParam(new URL(request.url), 'id');
  if (!id || !authReady(env)) return json(404, { error: 'not found' });
  const res = await rest(env, deps, `hall_entries?id=eq.${id}&status=eq.approved&select=picture`);
  const row = res.ok ? ((await res.json()) as { picture: string }[])[0] : undefined;
  const photo = decodeHeroPicture(row?.picture);
  if (!photo) return json(404, { error: 'not found' });
  return new Response(await photo.arrayBuffer(), {
    status: 200,
    // The address changes with every new picture (&v=), so it may be kept for long.
    headers: { 'Content-Type': photo.type, 'Cache-Control': 'public, max-age=86400, s-maxage=604800' },
  });
}

/**
 * 🦉 A battle question read by פרופסור ינשופי – recorded once on the admin page (table `hall_voices`), the same file
 * for every child. Public (no names, nothing personal) and kept by the CDN: the address carries the voice + the text's
 * fingerprint (&v=), so a new voice / wording is a new address. A missing / older recording → 404 (the duel stays silent).
 */
async function hallVoice(request: Request, env: LabEnv, deps: LabDeps): Promise<Response> {
  const url = new URL(request.url);
  const lang = url.searchParams.get('lang');
  const question = url.searchParams.get('q') ?? '';
  const version = url.searchParams.get('v') ?? '';
  const missing = () => new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  if ((lang !== 'he' && lang !== 'en') || !(HALL_QUESTIONS as readonly string[]).includes(question) || !/^[A-Za-z0-9._-]{1,80}$/.test(version)) return missing();
  if (!authReady(env)) return missing();
  const res = await rest(env, deps, `hall_voices?lang=eq.${lang}&question=eq.${question}&select=version,audio`);
  const row = res.ok ? ((await res.json()) as { version: string; audio: string }[])[0] : undefined;
  const m = row?.version === version ? /^data:audio\/wav;base64,([A-Za-z0-9+/=]+)$/.exec(row.audio) : null;
  if (!m) return missing();
  return new Response(Buffer.from(m[1], 'base64'), {
    status: 200,
    headers: { 'Content-Type': 'audio/wav', 'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable' },
  });
}

/**
 * 🏛️ Show a hero in the hall this week (it replaces the child's earlier one – one hero a week). It waits for the
 * owner: a Telegram photo with ✅ / ❌ buttons. The owner's own hero is shown at once. A hero the owner took out
 * (🗑️ after a report) can't be sent again this week.
 */
async function hallSubmit(request: Request, env: LabEnv, deps: LabDeps): Promise<Response> {
  const user = await sessionUser(request, env, deps);
  if (!user) return json(401, { error: 'sign in first' });
  const profile = await loadProfile(user.id, env, deps);
  if (!profile?.approved || profile.blocked) return json(403, { error: 'waiting for approval' });
  const now = deps.now();
  const recent = (hallSends.get(user.id) ?? []).filter((t) => now - t < 60 * 60_000);
  if (recent.length >= 6) return json(429, { error: 'too many' });

  const raw = await request.text();
  if (raw.length > 2_500_000) return json(413, { error: 'too large' });
  let body: Record<string, unknown>;
  try {
    body = asObject(JSON.parse(raw));
  } catch {
    return json(400, { error: 'invalid JSON' });
  }
  const heroId = typeof body.heroId === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(body.heroId) ? body.heroId : '';
  const hero = cleanHallHero(body.hero);
  if (!heroId || !hero) return json(400, { error: 'hero' });
  const nickname = cleanText(body.nickname, 16);
  if (!nickname) return json(409, { error: 'nickname' });
  const photo = decodeHeroPicture(body.image);
  if (!photo) return json(400, { error: 'picture' });

  const week = hallWeek(now);
  const mineRes = await rest(env, deps, `hall_entries?week=eq.${week}&user_id=eq.${encodeURIComponent(user.id)}&select=status&limit=1`);
  if (!mineRes.ok) return json(503, { error: 'the hall is not ready' });
  if (((await mineRes.json()) as { status: string }[])[0]?.status === 'removed') return json(403, { error: 'removed' });
  hallSends.set(user.id, [...recent, now]);

  const owner = isAdminUser(user, env);
  const status = owner ? 'approved' : 'pending';
  const res = await rest(env, deps, 'hall_entries?on_conflict=week,user_id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
    body: JSON.stringify({
      week,
      user_id: user.id,
      hero_id: heroId,
      status,
      hero,
      picture: body.image,
      nickname,
      emoji: cleanText(body.emoji, 16),
      submitted_at: new Date(now).toISOString(),
      reviewed_at: owner ? new Date(now).toISOString() : null,
      duels: 0,
      wins: 0,
    }),
  });
  const row = res.ok ? ((await res.json()) as HallRow[])[0] : undefined;
  if (!row) return json(503, { error: 'the hall is not ready' });

  if (!owner && env.APPROVE_SECRET) {
    const origin = new URL(request.url).origin;
    await sendTelegramPhoto(
      env,
      deps,
      photo,
      `🏛️ גיבור חדש מחכה להיכל\n🦸 ${hero.name}\n${hallAnimals(hero)}\n🧑‍🔬 כינוי: ${cleanText(body.emoji, 16)} ${nickname}\n👤 ${user.name} · ${user.email}`,
      [
        { text: '✅ לאשר', url: hallLink(origin, row, 'approve', env.APPROVE_SECRET) },
        { text: '❌ לדחות', url: hallLink(origin, row, 'reject', env.APPROVE_SECRET) },
      ],
    );
  }
  await logActivity(env, deps, user.id, 'hall', `🏛️ שלח/ה להיכל: ${hero.name}`);
  return json(200, { id: row.id, status });
}

const HALL_DONE: Record<HallDecision, { title: string; text: (name: string) => string; to: HallRow['status']; from: string }> = {
  approve: { title: '✅ אושר!', text: (n) => `${n} מוצג עכשיו בהיכל הגיבורים.`, to: 'approved', from: 'eq.pending' },
  reject: { title: '❌ נדחה', text: (n) => `${n} לא ייכנס להיכל. הילד/ה יכולים לשלוח גיבור אחר.`, to: 'rejected', from: 'eq.pending' },
  remove: { title: '🗑️ הוצא מההיכל', text: (n) => `${n} כבר לא מוצג בהיכל, ולא יוכל להישלח שוב השבוע.`, to: 'removed', from: 'in.(pending,approved)' },
};
const HALL_STATUS_HE: Record<string, string> = { pending: 'מחכה לאישור', approved: 'מוצג בהיכל', rejected: 'נדחה', removed: 'הוצא מההיכל' };

/** The owner's Telegram buttons on a hall entry (signed; one atomic step – a second tap changes nothing). */
async function hallReview(request: Request, env: LabEnv, deps: LabDeps): Promise<Response> {
  const url = new URL(request.url);
  const entry = uuidParam(url, 'entry');
  const t = Number(url.searchParams.get('t'));
  const decision = url.searchParams.get('d') as HallDecision;
  const sig = url.searchParams.get('sig') ?? '';
  const valid =
    entry &&
    env.APPROVE_SECRET &&
    authReady(env) &&
    HALL_DECISIONS.includes(decision) &&
    Number.isFinite(t) &&
    safeEqual(sig, hallSignature(entry, t, decision, env.APPROVE_SECRET));
  if (!valid) return html(403, '⛔ קישור לא תקין', 'אפשר לאשר גיבורים להיכל רק מהכפתור בהודעת הטלגרם.');
  const done = HALL_DONE[decision];
  const when = new Date(t).toISOString();
  const res = await rest(env, deps, `hall_entries?id=eq.${entry}&submitted_at=eq.${encodeURIComponent(when)}&status=${done.from}&select=id,user_id,hero`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ status: done.to, reviewed_at: new Date(deps.now()).toISOString() }),
  });
  if (!res.ok) return html(500, '😕 משהו השתבש', 'נסו ללחוץ שוב בעוד רגע.');
  const row = ((await res.json()) as Pick<HallRow, 'id' | 'user_id' | 'hero'>[])[0];
  if (row) {
    if (row.user_id) await logActivity(env, deps, row.user_id, 'hall', `🏛️ ${done.title} · ${row.hero?.name ?? ''}`);
    return html(200, done.title, done.text(row.hero?.name || 'הגיבור'));
  }
  // Nothing changed: already decided, or the child has sent another hero since.
  const now = await rest(env, deps, `hall_entries?id=eq.${entry}&select=status,submitted_at,hero`);
  const current = now.ok ? ((await now.json()) as Pick<HallRow, 'status' | 'submitted_at' | 'hero'>[])[0] : undefined;
  if (!current) return html(200, '🤔 לא נמצא', 'הגיבור כבר לא בהיכל (אולי השבוע נגמר או שהחשבון נמחק).');
  if (Date.parse(current.submitted_at) !== t) return html(200, '🔄 הוחלף', 'הילד/ה שלחו גיבור אחר מאז – הוא יגיע אליך בהודעה משלו.');
  return html(200, '✔️ כבר טופל', `${current.hero?.name ?? 'הגיבור'}: ${HALL_STATUS_HE[current.status] ?? current.status}.`);
}

/** A blocked user leaves the hall (best effort – the hall only shows approved entries anyway). */
async function removeFromHall(userId: string, env: LabEnv, deps: LabDeps): Promise<void> {
  try {
    await rest(env, deps, `hall_entries?user_id=eq.${encodeURIComponent(userId)}&status=in.(pending,approved)`, {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ status: 'removed', reviewed_at: new Date(deps.now()).toISOString() }),
    });
  } catch {
    // the table may not be there yet
  }
}

/** A reported hall entry: its own picture + a "🗑️ take it out" button for the owner. null = not a hall entry. */
async function hallReportExtras(
  entryId: string,
  origin: string,
  env: LabEnv,
  deps: LabDeps,
): Promise<{ photo: Blob | null; buttons: { text: string; url: string }[]; line: string } | null> {
  if (!UUID.test(entryId) || !env.APPROVE_SECRET) return null;
  const res = await rest(env, deps, `hall_entries?id=eq.${entryId}&select=id,submitted_at,picture,nickname,emoji,hero,status`);
  const row = res.ok ? ((await res.json()) as HallRow[])[0] : undefined;
  if (!row) return null;
  return {
    photo: decodeHeroPicture(row.picture),
    buttons: row.status === 'removed' ? [] : [{ text: '🗑️ להוציא מההיכל', url: hallLink(origin, row, 'remove', env.APPROVE_SECRET) }],
    line: `🧑‍🔬 של: ${row.emoji} ${row.nickname} · ${hallAnimals(row.hero)}`,
  };
}

/* ---------- ⚔️ hall duels (two hall heroes + a battle question; the child picks one) ---------- */

/** The battle questions' ids – the same as src/data/hallQuestions.ts (a test keeps them in step). */
export const HALL_QUESTIONS = [
  'battle', 'fast', 'strong', 'jump', 'city',
  'underwater', 'space', 'volcano', 'arctic', 'jungle',
  'funny', 'outfit', 'smart', 'hide', 'dance', 'pizza', 'special',
] as const;
/** Answers a child's day that count (add to the heroes' duels / wins). After that hall-duel answers `done` (see you tomorrow). */
export const HALL_COUNTED_A_DAY = 20;
/** Duels drawn for one child a day (a runaway loop can't fill the table). */
const HALL_DUELS_A_DAY = 300;
/** A duel must be answered within this time of being drawn. */
const HALL_DUEL_TTL_MS = 30 * 60_000;
/** The share of a hero's duels it won is shown from this many duels on (before: "one of the first"). */
const HALL_SHARE_FROM = 3;

/** The Israel calendar day (YYYY-MM-DD): the daily counted duels start again at midnight Israel time. */
export function israelDay(now: number): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now));
}

const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/**
 * Draws a fair duel: the hero with the FEWEST duels so far goes first (a hero sent on Thursday still gets its
 * turn), against a random opponent this child hasn't seen it against today. The child's own hero is never in it
 * (the caller leaves it out). The sides and the question are random (not the child's last question). null = fewer
 * than two heroes.
 */
export function pickDuel<T extends { id: string; duels?: number }>(
  entries: readonly T[],
  seenPairs: ReadonlySet<string>,
  lastQuestion: string | undefined,
  random: () => number = Math.random,
): { a: T; b: T; question: string } | null {
  if (entries.length < 2) return null;
  const order = entries.map((e) => ({ e, key: (e.duels ?? 0) + random() * 0.5 })).sort((x, y) => x.key - y.key).map((x) => x.e);
  let first = order[0];
  let opponents = order.filter((e) => e !== first && !seenPairs.has(pairKey(first.id, e.id)));
  for (const candidate of order) {
    const fresh = order.filter((e) => e !== candidate && !seenPairs.has(pairKey(candidate.id, e.id)));
    if (fresh.length) {
      first = candidate;
      opponents = fresh;
      break;
    }
  }
  if (!opponents.length) opponents = order.filter((e) => e !== first);
  const second = opponents[Math.floor(random() * opponents.length)];
  const questions = HALL_QUESTIONS.filter((q) => q !== lastQuestion);
  const question = questions[Math.floor(random() * questions.length)];
  return random() < 0.5 ? { a: first, b: second, question } : { a: second, b: first, question };
}

interface DuelRow {
  id: string;
  a: string;
  b: string;
  question: string;
  pick: string | null;
  counted: boolean;
  created_at: string;
}

/** The child's duels today (for the pairs already seen, the last question and the counted answers). */
async function duelsToday(userId: string, day: string, env: LabEnv, deps: LabDeps): Promise<DuelRow[] | null> {
  const res = await rest(env, deps, `hall_duels?voter=eq.${encodeURIComponent(userId)}&day=eq.${day}&select=id,a,b,question,pick,counted,created_at&order=created_at.asc&limit=${HALL_DUELS_A_DAY + 1}`);
  return res.ok ? ((await res.json()) as DuelRow[]) : null;
}
const countedLeft = (today: readonly DuelRow[]) => Math.max(0, HALL_COUNTED_A_DAY - today.filter((d) => d.counted).length);

/** ⚔️ A new duel for the child: two hall heroes (never their own) + a battle question. `few` = not enough heroes yet. */
async function hallDuel(request: Request, env: LabEnv, deps: LabDeps): Promise<Response> {
  const user = await sessionUser(request, env, deps);
  if (!user) return json(401, { error: 'sign in first' });
  if (!(await isApproved(user, env, deps))) return json(403, { error: 'waiting for approval' });
  const now = deps.now();
  const week = hallWeek(now);
  const day = israelDay(now);
  const [listRes, today] = await Promise.all([
    rest(env, deps, `hall_entries?${hallWeekFilter(week)}&status=eq.approved&select=id,user_id,hero,nickname,emoji,submitted_at,duels&limit=300`),
    duelsToday(user.id, day, env, deps),
  ]);
  if (!listRes.ok || !today) return json(503, { error: 'the hall is not ready' });
  if (today.length >= HALL_DUELS_A_DAY) return json(429, { error: 'too many' });
  const rows = ((await listRes.json()) as HallRow[]).filter((row) => row.user_id !== user.id);
  const seen = new Set(today.map((d) => pairKey(d.a, d.b)));
  // 20 picks today: no more duels until tomorrow (the owner's decision – no "playing for fun" that doesn't count).
  if (countedLeft(today) === 0) return json(200, { done: true, left: 0 });
  const duel = pickDuel(rows, seen, today.at(-1)?.question);
  if (!duel) return json(200, { few: true, left: countedLeft(today) });
  const res = await rest(env, deps, 'hall_duels', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ week, day, voter: user.id, a: duel.a.id, b: duel.b.id, question: duel.question, created_at: new Date(now).toISOString() }),
  });
  const row = res.ok ? ((await res.json()) as DuelRow[])[0] : undefined;
  if (!row) return json(503, { error: 'the hall is not ready' });
  return json(200, {
    duel: { id: row.id, question: duel.question, a: hallEntryView(duel.a, user.id), b: hallEntryView(duel.b, user.id) },
    left: countedLeft(today),
  });
}

/**
 * ⚔️ The child's pick in a duel the server drew for them (once – a second answer changes nothing). The first
 * HALL_COUNTED_A_DAY answers of the day count: +1 duel for both heroes, +1 win for the picked one. Answers with how
 * many of the picked hero's duels it won (`share`, from HALL_SHARE_FROM duels on) and the counted answers left today.
 */
async function hallVote(request: Request, env: LabEnv, deps: LabDeps): Promise<Response> {
  const user = await sessionUser(request, env, deps);
  if (!user) return json(401, { error: 'sign in first' });
  if (!(await isApproved(user, env, deps))) return json(403, { error: 'waiting for approval' });
  const body = await readJsonBody(request);
  const duelId = String(body?.duel ?? '');
  const pick = String(body?.pick ?? '');
  if (!UUID.test(duelId) || !UUID.test(pick)) return json(400, { error: 'bad duel' });
  const now = deps.now();
  const today = await duelsToday(user.id, israelDay(now), env, deps);
  if (!today) return json(503, { error: 'the hall is not ready' });
  const duel = today.find((d) => d.id === duelId);
  if (!duel || (pick !== duel.a && pick !== duel.b) || now - Date.parse(duel.created_at) > HALL_DUEL_TTL_MS) return json(400, { error: 'bad duel' });
  if (duel.pick) return json(409, { error: 'already' });
  const counted = countedLeft(today) > 0;
  // One atomic step: only while no pick is there yet (two taps at once can't both count).
  const res = await rest(env, deps, `hall_duels?id=eq.${duelId}&voter=eq.${encodeURIComponent(user.id)}&pick=is.null&select=id`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ pick, counted, voted_at: new Date(now).toISOString() }),
  });
  if (!res.ok) return json(503, { error: 'the hall is not ready' });
  if (!((await res.json()) as unknown[]).length) return json(409, { error: 'already' });
  if (counted) await rest(env, deps, 'rpc/hall_add_result', { method: 'POST', body: JSON.stringify({ duel: duelId }) });
  const statsRes = await rest(env, deps, `hall_entries?id=eq.${pick}&select=duels,wins`);
  const stats = statsRes.ok ? ((await statsRes.json()) as { duels: number; wins: number }[])[0] : undefined;
  const share = stats && stats.duels >= HALL_SHARE_FROM ? Math.round((stats.wins / stats.duels) * 100) : null;
  return json(200, { counted, left: countedLeft(today) - (counted ? 1 : 0), share });
}

/* ---------- 👑 the week's winner (stage 3) ---------- */

/** A hero needs this many duels in the week to win (one lucky duel is not a win). */
export const HALL_WIN_MIN_DUELS = 10;
/**
 * The winner's gift credits – the owner decides in TWO steps (the owner's decision): first ✅ / ❌ the winner itself (the
 * crown + the top of the hall), then, in a second question, 🪙 these credits or none.
 */
export const HALL_WIN_CREDITS = 5;
export const HALL_WIN_DECISIONS = ['approve', 'skip', 'gift', 'nogift'] as const;
type HallWinDecision = (typeof HALL_WIN_DECISIONS)[number];

/** The week before the current one (its key: that Friday's date). */
export function previousHallWeek(now: number): string {
  const d = new Date(`${hallWeek(now)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 7);
  return d.toISOString().slice(0, 10);
}

/**
 * The week's winner: the best share of duels won, among heroes with at least HALL_WIN_MIN_DUELS duels; a tie → more
 * duels, then the one sent first. null = no hero had enough duels.
 */
export function pickWinner<T extends Pick<HallRow, 'duels' | 'wins' | 'submitted_at'>>(rows: readonly T[]): T | null {
  const share = (r: T) => Number(r.wins ?? 0) / Number(r.duels ?? 1);
  const ranked = rows
    .filter((r) => Number(r.duels ?? 0) >= HALL_WIN_MIN_DUELS)
    .sort((a, b) => share(b) - share(a) || Number(b.duels) - Number(a.duels) || Date.parse(a.submitted_at) - Date.parse(b.submitted_at));
  return ranked[0] ?? null;
}

interface WinnerRow {
  week: string;
  entry_id: string | null;
  user_id: string | null;
  hero: HallHero | null;
  nickname: string | null;
  emoji: string | null;
  submitted_at: string | null;
  duels: number;
  wins: number;
  status: 'pending' | 'approved' | 'skipped' | 'none';
  /** The gift credits given to an approved winner: null = not decided yet, 0 = none. */
  prize?: number | null;
  /** Set by hand on the admin page (not by the week's duels). */
  manual?: boolean;
}

/** Signature of a winner button: the week + the decision. */
export function hallWinSignature(week: string, decision: string, secret: string): string {
  return createHmac('sha256', secret).update(`hall-win:${week}:${decision}`).digest('hex');
}
const hallWinLink = (origin: string, week: string, decision: HallWinDecision, secret: string) =>
  `${origin}/api/lab?action=hall-winner&week=${week}&d=${decision}&sig=${hallWinSignature(week, decision, secret)}`;

/** Weeks already closed (memory of one server instance – saves the lookup on every hall visit). */
const closedWeeks = new Set<string>();

/**
 * Closes the last week once (after Friday 12:00): picks the winner, keeps it in `hall_winners` (one row a week – the
 * first server to insert it sends the Telegram; others change nothing) and asks the owner: ✅ +5 credits and the crown,
 * or ❌ not this week. Called by the weekly cron (`hall-close`) and, as a backup, by the first hall visit after it.
 */
async function closeHallWeek(origin: string, env: LabEnv, deps: LabDeps): Promise<void> {
  if (!authReady(env)) return;
  const week = previousHallWeek(deps.now());
  if (closedWeeks.has(week)) return;
  const known = await rest(env, deps, `hall_winners?week=eq.${week}&select=week`);
  if (!known.ok) return; // no table yet
  if (((await known.json()) as unknown[]).length) {
    closedWeeks.add(week);
    return;
  }
  const listRes = await rest(env, deps, `hall_entries?week=eq.${week}&status=eq.approved&select=id,user_id,hero,nickname,emoji,submitted_at,duels,wins&limit=1000`);
  if (!listRes.ok) return;
  const rows = (await listRes.json()) as HallRow[];
  const winner = pickWinner(rows);
  const row: WinnerRow = {
    week,
    entry_id: winner?.id ?? null,
    user_id: winner?.user_id ?? null,
    hero: winner?.hero ?? null,
    nickname: winner?.nickname ?? null,
    emoji: winner?.emoji ?? null,
    submitted_at: winner?.submitted_at ?? null,
    duels: Number(winner?.duels ?? 0),
    wins: Number(winner?.wins ?? 0),
    status: winner ? 'pending' : 'none',
  };
  const ins = await rest(env, deps, 'hall_winners', {
    method: 'POST',
    headers: { Prefer: 'resolution=ignore-duplicates,return=representation' },
    body: JSON.stringify(row),
  });
  if (!ins.ok) return;
  closedWeeks.add(week);
  if (!((await ins.json()) as unknown[]).length) return; // another server closed it first
  // 🧪 The lab heroes start the new week from zero, like everyone.
  await rest(env, deps, `hall_entries?week=eq.${HALL_LAB}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ duels: 0, wins: 0 }),
  }).catch(() => undefined);
  if (!winner) {
    if (rows.length) await sendTelegram(env, deps, `🏛️ שבוע ההיכל נסגר – אף גיבור לא הגיע ל-${HALL_WIN_MIN_DUELS} קרבות, אז אין גיבור שבוע הפעם.`);
    return;
  }
  if (!env.APPROVE_SECRET) return;
  const pct = Math.round((row.wins / Math.max(1, row.duels)) * 100);
  const caption = [
    `👑 גיבור השבוע בהיכל: ${winner.hero.name}`,
    hallAnimals(winner.hero),
    `${winner.emoji} ${winner.nickname}`,
    `🏆 ניצח ב-${row.wins} מתוך ${row.duels} קרבות (${pct}%) · ${rows.length} גיבורים בהיכל`,
    'לאשר אותו כגיבור השבוע? הוא יוצג בראש ההיכל, והילד/ה יקבלו כתר 👑 לשבוע. (על קרדיטים אשאל אחרי האישור.)',
  ].join('\n');
  const buttons = [
    { text: '✅ לאשר כגיבור השבוע', url: hallWinLink(origin, week, 'approve', env.APPROVE_SECRET) },
    { text: '❌ לא השבוע', url: hallWinLink(origin, week, 'skip', env.APPROVE_SECRET) },
  ];
  const pic = await rest(env, deps, `hall_entries?id=eq.${winner.id}&select=picture`);
  const photo = pic.ok ? decodeHeroPicture(((await pic.json()) as { picture: string }[])[0]?.picture) : null;
  if (photo) await sendTelegramPhoto(env, deps, photo, caption, buttons);
  else await sendTelegram(env, deps, caption, buttons[0].text, buttons[0].url, buttons.slice(1));
}

type WinnerDone = { ok: boolean; changed: boolean; title: string; text: string };

/**
 * The owner's decisions on a week's winner (Telegram buttons or the admin page), each one atomic – a second tap changes
 * nothing. Step 1: ✅ approve (crown + top of the hall) / ❌ skip. Step 2, only after ✅: 🪙 gift the credits / none.
 * `origin` given (a Telegram tap) → after ✅ the credits question is sent as a new Telegram message.
 */
async function decideHallWinner(week: string, decision: HallWinDecision, env: LabEnv, deps: LabDeps, origin?: string): Promise<WinnerDone> {
  const failed: WinnerDone = { ok: false, changed: false, title: '😕 משהו השתבש', text: 'נסו שוב בעוד רגע.' };
  const prizeStep = decision === 'gift' || decision === 'nogift';
  const res = prizeStep
    ? await rest(env, deps, `hall_winners?week=eq.${week}&status=eq.approved&prize=is.null&select=user_id,hero`, {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ prize: decision === 'gift' ? HALL_WIN_CREDITS : 0 }),
      })
    : await rest(env, deps, `hall_winners?week=eq.${week}&status=eq.pending&select=user_id,hero`, {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ status: decision === 'approve' ? 'approved' : 'skipped', decided_at: new Date(deps.now()).toISOString() }),
      });
  if (!res.ok) return failed;
  const row = ((await res.json()) as Pick<WinnerRow, 'user_id' | 'hero'>[])[0];
  if (!row) {
    const now = await rest(env, deps, `hall_winners?week=eq.${week}&select=status,prize`);
    const cur = now.ok ? ((await now.json()) as Pick<WinnerRow, 'status' | 'prize'>[])[0] : undefined;
    const text = !cur
      ? 'לא נמצא גיבור לשבוע הזה.'
      : prizeStep && cur.status === 'approved'
        ? cur.prize
          ? `כבר נתת ${cur.prize} קרדיטים.`
          : 'כבר בחרת בלי קרדיטים.'
        : cur.status === 'approved'
          ? 'גיבור השבוע כבר אושר.'
          : cur.status === 'skipped'
            ? 'כבר בחרת "לא השבוע".'
            : cur.status === 'pending'
              ? 'קודם צריך לאשר את גיבור השבוע.'
              : 'לא היה גיבור שבוע.';
    return { ok: true, changed: false, title: '✔️ כבר טופל', text };
  }
  const name = row.hero?.name ?? 'הגיבור';
  if (decision === 'skip') {
    if (row.user_id) await logActivity(env, deps, row.user_id, 'hall', `👑 לא נבחר לגיבור השבוע · ${name}`);
    return { ok: true, changed: true, title: '👌 לא השבוע', text: `${name} לא יוצג כגיבור השבוע.` };
  }
  if (decision === 'approve') {
    if (row.user_id) await logActivity(env, deps, row.user_id, 'hall', `👑 גיבור השבוע · ${name}`);
    if (origin && env.APPROVE_SECRET)
      await sendTelegram(
        env,
        deps,
        `🪙 ${name} אושר כגיבור השבוע. לתת לילד/ה גם ${HALL_WIN_CREDITS} קרדיטים במתנה?`,
        `🪙 כן, +${HALL_WIN_CREDITS} קרדיטים`,
        hallWinLink(origin, week, 'gift', env.APPROVE_SECRET),
        [{ text: '🚫 בלי קרדיטים', url: hallWinLink(origin, week, 'nogift', env.APPROVE_SECRET) }],
      );
    return {
      ok: true,
      changed: true,
      title: '👑 אושר!',
      text: `${name} הוא גיבור ההיכל של השבוע: הכתר והגיבור בראש ההיכל – עד יום שישי הבא. ${origin ? 'שלחתי לך בטלגרם שאלה על הקרדיטים.' : ''}`.trim(),
    };
  }
  if (decision === 'nogift' || !row.user_id) return { ok: true, changed: true, title: '👌 בלי קרדיטים', text: `${name} נשאר גיבור השבוע, בלי קרדיטים.` };
  const balance = await rpcNumber(env, deps, 'add_credits', { uid: row.user_id, amount: HALL_WIN_CREDITS });
  if (balance !== null && balance >= 0) await noteCreditGift(row.user_id, HALL_WIN_CREDITS, env, deps);
  await logActivity(env, deps, row.user_id, 'hall', `🪙 מתנה לגיבור השבוע · ${name} · +${HALL_WIN_CREDITS}`);
  return { ok: true, changed: true, title: '🪙 נשלח!', text: `${HALL_WIN_CREDITS} קרדיטים נוספו לילד/ה של ${name}.` };
}

/** The owner's ✅ / ❌ on the week's winner – the signed Telegram buttons. */
async function hallWinner(request: Request, env: LabEnv, deps: LabDeps): Promise<Response> {
  const url = new URL(request.url);
  const week = url.searchParams.get('week') ?? '';
  const decision = url.searchParams.get('d') as HallWinDecision;
  const sig = url.searchParams.get('sig') ?? '';
  const valid =
    /^\d{4}-\d{2}-\d{2}$/.test(week) &&
    env.APPROVE_SECRET &&
    authReady(env) &&
    HALL_WIN_DECISIONS.includes(decision) &&
    safeEqual(sig, hallWinSignature(week, decision, env.APPROVE_SECRET));
  if (!valid) return html(403, '⛔ קישור לא תקין', 'אפשר לאשר את גיבור השבוע רק מהכפתור בהודעת הטלגרם.');
  const done = await decideHallWinner(week, decision, env, deps, url.origin);
  return html(done.ok ? 200 : 500, done.title, done.text);
}

/** The last week's approved winner (shown at the top of the hall all this week), or null. */
async function hallChampion(userId: string, env: LabEnv, deps: LabDeps) {
  const res = await rest(env, deps, `hall_winners?week=eq.${previousHallWeek(deps.now())}&status=eq.approved&select=*`);
  const row = res.ok ? ((await res.json()) as WinnerRow[])[0] : undefined;
  if (!row?.entry_id || !row.hero || !row.submitted_at) return null;
  return {
    week: row.week,
    hero: row.hero,
    nickname: row.nickname ?? '',
    emoji: row.emoji ?? '',
    picture: hallPictureUrl({ id: row.entry_id, submitted_at: row.submitted_at }),
    duels: row.duels,
    wins: row.wins,
    mine: Boolean(row.user_id) && row.user_id === userId,
    ...(row.user_id || !row.entry_id ? {} : { house: true }),
    /** gift credits the winner got (0 = none / not decided yet) */
    credits: row.prize ?? 0,
  };
}

/** 👑 Is this user last week's approved winner? (the crown on their profile picture this week) */
async function wearsCrown(userId: string, env: LabEnv, deps: LabDeps): Promise<boolean> {
  try {
    const res = await rest(env, deps, `hall_winners?week=eq.${previousHallWeek(deps.now())}&status=eq.approved&user_id=eq.${encodeURIComponent(userId)}&select=week`);
    return res.ok && ((await res.json()) as unknown[]).length > 0;
  } catch {
    return false;
  }
}

/** The weekly cron (vercel.json, Friday after 12:00 Israel time). With CRON_SECRET set, only Vercel's call counts. */
async function hallClose(request: Request, env: LabEnv, deps: LabDeps): Promise<Response> {
  if (env.CRON_SECRET && request.headers.get('authorization') !== `Bearer ${env.CRON_SECRET}`) return json(401, { error: 'cron only' });
  await closeHallWeek(new URL(request.url).origin, env, deps);
  return json(200, { ok: true });
}

/* ---------- 🛒 credit purchases (Google Play Billing) ---------- */

/** Google Play product id → credits. The same ids as src/data/creditPacks.ts (a test keeps them in step). */
export const CREDIT_PACKS: Record<string, number> = { credits_5: 5, credits_12: 12, credits_25: 25, credits_50: 50 };

interface PlayServiceAccount {
  client_email: string;
  private_key: string;
}

/** GOOGLE_PLAY_SERVICE_ACCOUNT: the JSON key file's text, or the same in base64 (easier to paste into Vercel). */
export function playServiceAccount(env: LabEnv): PlayServiceAccount | null {
  const raw = env.GOOGLE_PLAY_SERVICE_ACCOUNT?.trim();
  if (!raw) return null;
  for (const text of [raw, Buffer.from(raw, 'base64').toString('utf8')]) {
    try {
      const parsed = JSON.parse(text) as Partial<PlayServiceAccount>;
      if (typeof parsed.client_email === 'string' && typeof parsed.private_key === 'string') {
        return { client_email: parsed.client_email, private_key: parsed.private_key };
      }
    } catch {
      // try the next form
    }
  }
  return null;
}

let playToken: { value: string; exp: number } | null = null;
const purchaseHits = new Map<string, number[]>();

/** An OAuth access token for the Google Play Developer API (a signed JWT → oauth2.googleapis.com). Cached ~1 hour. */
async function playAccessToken(env: LabEnv, deps: LabDeps): Promise<string | null> {
  if (playToken && playToken.exp > deps.now() + 60_000) return playToken.value;
  const account = playServiceAccount(env);
  if (!account) return null;
  const now = Math.floor(deps.now() / 1000);
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const unsigned = `${part({ alg: 'RS256', typ: 'JWT' })}.${part({
    iss: account.client_email,
    scope: 'https://www.googleapis.com/auth/androidpublisher',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  })}`;
  const signature = createSign('RSA-SHA256').update(unsigned).sign(account.private_key.replace(/\\n/g, '\n'), 'base64url');
  const res = await deps.fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${signature}` }).toString(),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) return null;
  playToken = { value: data.access_token, exp: deps.now() + (data.expires_in ?? 3600) * 1000 };
  return playToken.value;
}

interface PlayPurchase {
  /** 0 = purchased, 1 = canceled, 2 = pending (e.g. cash payment not done yet). */
  purchaseState?: number;
  /** 0 = not acknowledged yet (Google refunds after 3 days unless acknowledged / consumed). */
  acknowledgementState?: number;
  consumptionState?: number;
  orderId?: string;
  /** 0 = a license tester's test purchase (absent for real money). */
  purchaseType?: number;
}

/**
 * The price the app saw at Google ({ currency, value } from the Digital Goods API), for the owner's notice only: Google's
 * purchase check has no price in it. Formatted ("‏9.90 ₪"). Anything odd → null (the line is left out).
 */
export function paidLine(price: unknown, test: boolean): string | null {
  const p = price as { currency?: unknown; value?: unknown } | null;
  const currency = typeof p?.currency === 'string' ? p.currency.toUpperCase() : '';
  const value = Number(p?.value);
  if (!/^[A-Z]{3}$/.test(currency) || !Number.isFinite(value) || value <= 0 || value > 10_000) return null;
  let text: string;
  try {
    text = new Intl.NumberFormat('he-IL', { style: 'currency', currency }).format(value);
  } catch {
    return null;
  }
  if (test) return `💳 מחיר: ${text} (בדיקה – לא חויב)`;
  return `💳 שילם/ה: <b>${text}</b>`;
}

/**
 * 🛒 The Play app bought credits: check the purchase with Google, add the credits once (the database refuses a
 * token it has seen), then consume it at Google (so the pack can be bought again and is never auto-refunded).
 * Sending the same purchase again is safe: { already: true } and the current balance.
 */
async function purchase(request: Request, env: LabEnv, deps: LabDeps): Promise<Response> {
  const user = await sessionUser(request, env, deps);
  if (!user) return json(401, { error: 'sign in first' });
  const now = deps.now();
  const recent = (purchaseHits.get(user.id) ?? []).filter((t) => now - t < 60 * 60_000);
  if (recent.length >= 30) return json(429, { error: 'too many' });
  purchaseHits.set(user.id, [...recent, now]);

  const body = await readJsonBody(request);
  const productId = String(body?.productId ?? '');
  const token = typeof body?.purchaseToken === 'string' ? body.purchaseToken : '';
  const credits = CREDIT_PACKS[productId];
  if (!credits || !/^[\w.\-:]{10,1000}$/.test(token)) return json(400, { error: 'unknown product or token' });

  const access = await playAccessToken(env, deps);
  if (!access) return json(503, { error: 'billing is not set up' });
  const pkg = env.PLAY_PACKAGE_NAME || 'com.magen86.superlab';
  const base = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodeURIComponent(pkg)}/purchases/products/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(token)}`;
  const auth = { Authorization: `Bearer ${access}` };
  const check = await deps.fetch(base, { headers: auth });
  if (check.status === 400 || check.status === 404 || check.status === 410) return json(400, { error: 'not a purchase' });
  if (!check.ok) return json(502, { error: 'Google did not answer' });
  const info = (await check.json()) as PlayPurchase;
  if (info.purchaseState !== 0) return json(409, { error: info.purchaseState === 2 ? 'pending' : 'canceled' });
  const test = info.purchaseType === 0;

  const balance = await rpcNumber(env, deps, 'record_purchase', {
    uid: user.id,
    token,
    order_ref: info.orderId ?? null,
    product: productId,
    amount: credits,
    is_test: test,
  });
  if (balance === null) return json(502, { error: 'could not save the purchase' });
  if (balance === -1) return json(404, { error: 'no such user' });

  // Done at Google (best effort – a failure here is retried when the app sends the purchase again).
  if (info.acknowledgementState === 0) await deps.fetch(`${base}:acknowledge`, { method: 'POST', headers: auth }).catch(() => null);
  if (info.consumptionState !== 1) await deps.fetch(`${base}:consume`, { method: 'POST', headers: auth }).catch(() => null);

  if (balance === -2) {
    const state = await creditState(user, env, deps);
    return json(200, { credits: state.credits, added: 0, already: true });
  }
  const paid = paidLine(body?.price, test);
  await logActivity(env, deps, user.id, 'purchase', `🛒 ${productId} · +${credits}${test ? ' · 🧪 בדיקה' : ''} · יתרה ${balance}`);
  await sendSaleTelegram(
    env,
    deps,
    [
      test ? '🧪🛒🧪 <b>קניית בדיקה – בלי כסף</b>' : '💰💰💰 <b>קנייה חדשה!</b> 💰💰💰',
      '━━━━━━━━━━━━',
      `🛒 <b>+${credits} קרדיטים</b> (${escapeHtml(productId)})`,
      ...(paid ? [paid] : []),
      `👤 ${escapeHtml(user.name)}`,
      `✉️ ${escapeHtml(user.email)}`,
      `🪙 יתרה: ${balance}`,
      ...(info.orderId ? [`🧾 <code>${escapeHtml(info.orderId)}</code>`] : []),
    ].join('\n'),
  );
  return json(200, { credits: balance, added: credits });
}

/* ---------- 🐞 errors in the app + wizard drop-off ---------- */

const errorHits = new Map<string, number[]>();
/** The same error (by its message) alerts the owner at most once an hour. */
const errorAlerts = new Map<string, number>();
const MAX_ERROR_ALERTS_PER_DAY = 30;
let errorAlertDay = { day: '', count: 0 };

/** An error the app caught (window.onerror, a failed screen…) → the activity log + a Telegram alert to the owner. */
async function clientError(request: Request, env: LabEnv, deps: LabDeps): Promise<Response> {
  const open = !authReady(env);
  const user = open ? null : await sessionUser(request, env, deps);
  if (!open && !user) return json(401, { error: 'sign in first' });
  const who = user?.id ?? `ip:${request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local'}`;
  const now = deps.now();
  const recent = (errorHits.get(who) ?? []).filter((t) => now - t < 60 * 60_000);
  if (recent.length >= 10) return json(429, { error: 'too many' });
  errorHits.set(who, [...recent, now]);

  const body = await readJsonBody(request);
  const message = cleanText(body?.message, 300);
  if (!message) return json(400, { error: 'message required' });
  const where = cleanText(body?.where, 80);
  const stack = cleanText(typeof body?.stack === 'string' ? body.stack.split('\n').slice(0, 4).join(' | ') : '', 500);
  const page = cleanText(body?.page, 80);
  const agent = cleanText(body?.agent, 160);
  const version = cleanText(body?.version, 40);

  if (user) await logActivity(env, deps, user.id, 'client-error', `${where ? `${where}: ` : ''}${message}`);

  const fingerprint = `${where}|${message.slice(0, 120)}`;
  const day = new Date(now).toISOString().slice(0, 10);
  if (errorAlertDay.day !== day) errorAlertDay = { day, count: 0 };
  const alerted = errorAlerts.get(fingerprint) ?? -Infinity;
  if (now - alerted >= 60 * 60_000 && errorAlertDay.count < MAX_ERROR_ALERTS_PER_DAY) {
    errorAlerts.set(fingerprint, now);
    errorAlertDay.count++;
    await sendTelegram(
      env,
      deps,
      [
        '🐞 תקלה באפליקציה',
        where && `📍 ${where}${page ? ` · ${page}` : ''}`,
        `💬 ${message}`,
        stack && `🧵 ${stack}`,
        `👤 ${user ? `${user.name} · ${user.email}` : 'אורח/ת'}`,
        agent && `📱 ${agent}`,
        version && `🏷️ ${version}`,
      ]
        .filter(Boolean)
        .join('\n'),
    );
  }
  return json(200, { logged: true });
}

/** The steps a child walks through – the admin page shows how many users reached each one. */
export const FUNNEL_STEPS = [
  'open',
  'creator-1',
  'creator-2',
  'creator-3',
  'creator-4',
  'creator-5',
  'creator-6',
  'hero-made',
  'story-open',
  'story-made',
] as const;
const funnelSeen = new Map<string, number>();

async function funnel(request: Request, env: LabEnv, deps: LabDeps): Promise<Response> {
  const user = await sessionUser(request, env, deps);
  if (!user) return json(401, { error: 'sign in first' });
  const body = await readJsonBody(request);
  const step = String(body?.step ?? '');
  if (!(FUNNEL_STEPS as readonly string[]).includes(step)) return json(400, { error: 'unknown step' });
  if (isAdminUser(user, env)) return json(200, { logged: false });
  const key = `${user.id}:${step}`;
  const now = deps.now();
  if (now - (funnelSeen.get(key) ?? -Infinity) < 30 * 60_000) return json(200, { logged: false });
  if (funnelSeen.size > 20_000) funnelSeen.clear();
  funnelSeen.set(key, now);
  await logActivity(env, deps, user.id, 'funnel', step);
  return json(200, { logged: true });
}

/** How many different users reached each step in the last `days` days (in step order). */
export function funnelCounts(rows: readonly { user_id: string | null; detail: string | null }[]): { step: string; users: number }[] {
  return FUNNEL_STEPS.map((step) => ({
    step,
    users: new Set(rows.filter((r) => r.detail === step && r.user_id).map((r) => r.user_id)).size,
  }));
}

/**
 * Deletes the signed-in user's account: the auth user and – by cascade – profile, heroes, books, coloring pages and
 * activity. The database keeps only a one-way email fingerprint (no second welcome gift, a block stays). The owner's
 * account cannot be deleted this way.
 */
async function deleteAccount(request: Request, env: LabEnv, deps: LabDeps): Promise<Response> {
  const user = await sessionUser(request, env, deps);
  if (!user) return json(401, { error: 'sign in first' });
  if (isAdminUser(user, env)) return json(403, { error: 'the owner account cannot be deleted here' });
  // 👑 A weekly winner's row stays (so the week is not closed again) – without the hero's copy or the nickname.
  await rest(env, deps, `hall_winners?user_id=eq.${encodeURIComponent(user.id)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ hero: null, nickname: null, emoji: null, entry_id: null }),
  }).catch(() => undefined);
  const res = await rest(env, deps, 'rpc/delete_account', { method: 'POST', body: JSON.stringify({ uid: user.id }) });
  if (!res.ok || (await res.json()) !== true) return json(502, { error: 'could not delete' });
  for (const [token, entry] of sessionCache) if (entry.user.id === user.id) sessionCache.delete(token);
  approvedCache.delete(user.id);
  welcomeChecked.delete(user.id);
  lastVisit.delete(user.id);
  creationNotices.hero.delete(user.id);
  creationNotices.story.delete(user.id);
  await sendTelegram(env, deps, `🗑️ ${user.name} מחק/ה את החשבון (וכל הגיבורים והספרים נמחקו)`);
  return json(200, { deleted: true });
}

/** "I need more credits" → one Telegram message to the owner with quick-add buttons (at most once an hour). */
async function requestCredits(request: Request, env: LabEnv, deps: LabDeps): Promise<Response> {
  const user = await sessionUser(request, env, deps);
  if (!user) return json(401, { error: 'sign in first' });
  const profile = await loadProfile(user.id, env, deps);
  if (!profile?.approved) return json(403, { error: 'waiting for approval' });
  const last = profile.credit_request_at ? Date.parse(profile.credit_request_at) : 0;
  if (last && deps.now() - last < CREDIT_REQUEST_EVERY_MS) return json(200, { sent: false, alreadyAsked: true });
  if (!env.APPROVE_SECRET) return json(503, { error: 'requests are not configured' });

  const now = deps.now();
  if (!(await updateProfile(user.id, { credit_request_at: new Date(now).toISOString() }, env, deps))) return json(502, { error: 'could not save' });
  const origin = new URL(request.url).origin;
  const link = (amount: number) =>
    `${origin}/api/lab?action=grant-credits&user=${encodeURIComponent(user.id)}&amount=${amount}&t=${now}&sig=${creditSignature(user.id, amount, now, env.APPROVE_SECRET!)}`;
  const [firstAmount, ...rest] = CREDIT_BUTTONS;
  const sent = await sendTelegram(
    env,
    deps,
    `🪙 בקשה לעוד קרדיטים\n👤 ${user.name}\n✉️ ${user.email}\nיתרה עכשיו: ${profile.credits ?? 0}\n\nכמה להוסיף?`,
    `+${firstAmount}`,
    link(firstAmount),
    rest.map((amount) => ({ text: `+${amount}`, url: link(amount) })),
  );
  if (!sent) {
    await updateProfile(user.id, { credit_request_at: null }, env, deps); // let them try again
    return json(502, { error: 'could not send' });
  }
  await logActivity(env, deps, user.id, 'credits', `🙋 ביקש/ה עוד קרדיטים · יתרה ${profile.credits ?? 0}`);
  return json(200, { sent: true });
}

/** The owner's Telegram button: adds the credits (signed link, works once per request). */
async function grantCredits(request: Request, env: LabEnv, deps: LabDeps): Promise<Response> {
  const url = new URL(request.url);
  const userId = url.searchParams.get('user') ?? '';
  const amount = Number(url.searchParams.get('amount'));
  const t = Number(url.searchParams.get('t'));
  const sig = url.searchParams.get('sig') ?? '';
  const valid =
    userId &&
    env.APPROVE_SECRET &&
    authReady(env) &&
    ([...CREDIT_BUTTONS, ...OLD_CREDIT_BUTTONS] as readonly number[]).includes(amount) &&
    Number.isFinite(t) &&
    safeEqual(sig, creditSignature(userId, amount, t, env.APPROVE_SECRET));
  if (!valid) return html(403, '⛔ קישור לא תקין', 'אפשר להוסיף קרדיטים רק מהכפתור בהודעת הטלגרם.');
  const profile = await loadProfile(userId, env, deps);
  if (!profile) return html(404, '🤔 משתמש לא נמצא', 'ייתכן שהחשבון נמחק.');
  const who = profile.name || profile.email || 'המשתמש';
  // Once per request: the button belongs to this exact request time. The claim is ONE atomic database step
  // (clear credit_request_at only if it still holds this time), so two taps / a double-loading Telegram browser
  // arriving together can't both add credits – only the request that claimed it goes on.
  const requestedAt = new Date(t).toISOString();
  if (!(await claimCreditRequest(userId, requestedAt, env, deps))) {
    const latest = await loadProfile(userId, env, deps);
    return html(200, '✔️ כבר טופל', `הבקשה הזו של ${who} כבר טופלה. יתרה: ${latest?.credits ?? profile.credits ?? 0}.`);
  }
  const balance = await rpcNumber(env, deps, 'add_credits', { uid: userId, amount });
  if (balance === null || balance < 0) {
    await updateProfile(userId, { credit_request_at: requestedAt }, env, deps); // un-claim so the button works again
    return html(500, '😕 משהו השתבש', 'נסו ללחוץ שוב בעוד רגע.');
  }
  await noteCreditGift(userId, amount, env, deps);
  await logActivity(env, deps, userId, 'credits', `+${amount} · טלגרם · יתרה ${balance}`);
  return html(200, '✅ נוספו קרדיטים!', `${who} קיבל/ה ${amount} קרדיטים. יתרה עכשיו: ${balance}.`);
}

async function getCredits(request: Request, env: LabEnv, deps: LabDeps): Promise<Response> {
  const user = await sessionUser(request, env, deps);
  if (!user) return json(401, { error: 'sign in first' });
  return json(200, await creditState(user, env, deps));
}

/** The app showed "🎉 קיבלתם N קרדיטים!" – clear that much of the unseen gift (a newer grant stays). */
async function creditGiftSeen(request: Request, env: LabEnv, deps: LabDeps): Promise<Response> {
  const user = await sessionUser(request, env, deps);
  if (!user) return json(401, { error: 'sign in first' });
  const input = await readJsonBody(request);
  const amount = Math.round(Number(input?.amount));
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) return json(400, { error: 'amount required' });
  const left = await rpcNumber(env, deps, 'seen_credit_gift', { uid: user.id, amount });
  if (left === null) return json(502, { error: 'could not save' });
  return json(200, { gift: Math.max(0, left) });
}

/** The owner only: returns the admin user, or a 401/403 response. */
async function requireAdmin(request: Request, env: LabEnv, deps: LabDeps): Promise<SessionUser | Response> {
  if (!authReady(env)) return json(503, { error: 'accounts are not configured' });
  const user = await sessionUser(request, env, deps);
  if (!user) return json(401, { error: 'sign in first' });
  if (!isAdminUser(user, env)) return json(403, { error: 'admins only' });
  return user;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuidParam = (url: URL, name: string) => {
  const v = url.searchParams.get(name) ?? '';
  return UUID.test(v) ? v : '';
};
const idParam = (url: URL, name: string) => {
  const v = url.searchParams.get(name) ?? '';
  return /^[A-Za-z0-9_-]{1,80}$/.test(v) ? v : '';
};

async function restJson(env: LabEnv, deps: LabDeps, path: string, init?: RequestInit): Promise<unknown> {
  const res = await rest(env, deps, path, init);
  if (!res.ok) throw new Error(`db ${res.status}`);
  return res.json();
}

async function readJsonBody(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const raw = await request.text();
    if (raw.length > 512 * 1024) return null;
    const parsed: unknown = JSON.parse(raw);
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

async function adminAction(action: string, request: Request, env: LabEnv, deps: LabDeps): Promise<Response> {
  const admin = await requireAdmin(request, env, deps);
  if (admin instanceof Response) return admin;
  const url = new URL(request.url);

  if (request.method === 'GET' && action === 'admin-overview') {
    const [overview, users, config] = await Promise.all([
      restJson(env, deps, 'rpc/admin_overview', { method: 'POST', body: '{}' }),
      restJson(env, deps, 'rpc/admin_user_stats', { method: 'POST', body: '{}' }),
      loadConfig(env, deps),
    ]);
    return json(200, { overview, users, config, adminId: admin.id });
  }

  if (request.method === 'GET' && action === 'admin-activity') {
    const user = uuidParam(url, 'user');
    const before = Math.floor(Number(url.searchParams.get('before')) || 0);
    const filters = [user ? `user_id=eq.${user}` : '', before > 0 ? `id=lt.${before}` : ''].filter(Boolean);
    // Wizard steps ("funnel") would flood the log – they have their own summary (admin-funnel); a new user's source
    // is already on their "approved" row (admin-sources counts them).
    const rows = await restJson(env, deps, ['activity?select=id,user_id,kind,detail,created_at&kind=not.in.(funnel,source)&order=id.desc&limit=100', ...filters].join('&'));
    return json(200, { rows });
  }

  // 🦉 The battle questions' recordings (made on the admin page, one by one): what is kept, and keep one more.
  if (request.method === 'GET' && action === 'admin-hall-voices') {
    const rows = await restJson(env, deps, 'hall_voices?select=lang,question,version');
    return json(200, { rows });
  }
  if (request.method === 'POST' && action === 'admin-hall-voice') {
    const body = await readJsonBody(request);
    const lang = body?.lang === 'he' || body?.lang === 'en' ? body.lang : '';
    const question = typeof body?.question === 'string' && (HALL_QUESTIONS as readonly string[]).includes(body.question) ? body.question : '';
    const version = typeof body?.version === 'string' && /^[A-Za-z0-9._-]{1,80}$/.test(body.version) ? body.version : '';
    const audio = typeof body?.audio === 'string' && /^data:audio\/wav;base64,[A-Za-z0-9+/=]+$/.test(body.audio) ? body.audio : '';
    if (!lang || !question || !version || !audio) return json(400, { error: 'recording' });
    const res = await rest(env, deps, 'hall_voices', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ lang, question, version, audio, updated_at: new Date(deps.now()).toISOString() }),
    });
    return res.ok ? json(200, { ok: true }) : json(502, { error: 'could not save' });
  }

  // 🏛️ The hall on the admin page: this week's entries (any status, the owner sees the ranking), the winners so far.
  if (request.method === 'GET' && action === 'admin-hall') {
    const week = hallWeek(deps.now());
    const [entries, lab, winners] = await Promise.all([
      rest(env, deps, `hall_entries?week=eq.${week}&select=id,user_id,status,hero,nickname,emoji,submitted_at,duels,wins&order=submitted_at.desc&limit=1000`),
      rest(env, deps, `hall_entries?week=eq.${HALL_LAB}&select=id,hero_id,status,hero,nickname,emoji,submitted_at,duels,wins&order=submitted_at.asc&limit=20`),
      rest(env, deps, 'hall_winners?select=week,entry_id,user_id,hero,nickname,emoji,duels,wins,status,prize,manual,decided_at&order=week.desc&limit=20'),
    ]);
    // The lab heroes carry the owner's CURRENT nickname (it may have changed since they were added) – and so does a
    // lab hero shown as this week's champion.
    const labRows = (lab.ok ? await lab.json() : []) as { nickname?: string; emoji?: string }[];
    const name = await ownerHallName(admin.id, env, deps);
    if (labRows.some((r) => r.nickname !== name.nickname || r.emoji !== name.emoji)) {
      const patch = { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(name) };
      await Promise.all([
        rest(env, deps, `hall_entries?week=eq.${HALL_LAB}`, patch),
        rest(env, deps, `hall_winners?week=eq.${previousHallWeek(deps.now())}&user_id=is.null&entry_id=not.is.null`, patch),
      ]);
      labRows.forEach((r) => Object.assign(r, name));
    }
    return json(200, {
      week,
      minDuels: HALL_WIN_MIN_DUELS,
      /** the week whose winner is shown at the top of the hall now */
      championWeek: previousHallWeek(deps.now()),
      credits: HALL_WIN_CREDITS,
      entries: entries.ok ? await entries.json() : [],
      lab: labRows,
      labMax: HALL_LAB_MAX,
      winners: winners.ok ? await winners.json() : [],
      ready: entries.ok,
    });
  }
  // A hall entry's own picture for the admin page (any status – the public one shows approved entries only).
  if (request.method === 'GET' && action === 'admin-hall-picture') {
    const id = uuidParam(url, 'id');
    const res = id ? await rest(env, deps, `hall_entries?id=eq.${id}&select=picture`) : null;
    const photo = res?.ok ? decodeHeroPicture(((await res.json()) as { picture: string }[])[0]?.picture) : null;
    if (!photo) return json(404, { error: 'not found' });
    return new Response(await photo.arrayBuffer(), { status: 200, headers: { 'Content-Type': photo.type, 'Cache-Control': 'private, max-age=3600' } });
  }
  // 🧪 A lab hero: one of the owner's own heroes plays in the hall every week (at most HALL_LAB_MAX), never wins.
  if (request.method === 'POST' && action === 'admin-hall-lab') {
    const raw = await request.text();
    if (raw.length > 2_500_000) return json(413, { error: 'too large' });
    let body: Record<string, unknown>;
    try {
      body = asObject(JSON.parse(raw));
    } catch {
      return json(400, { error: 'invalid JSON' });
    }
    const heroId = typeof body.heroId === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(body.heroId) ? body.heroId : '';
    const hero = cleanHallHero(body.hero);
    if (!heroId || !hero || !decodeHeroPicture(body.image)) return json(400, { error: 'hero' });
    const now = await rest(env, deps, `hall_entries?week=eq.${HALL_LAB}&select=hero_id`);
    if (!now.ok) return json(503, { error: 'the hall is not ready' });
    const have = (await now.json()) as { hero_id: string }[];
    if (have.some((r) => r.hero_id === heroId)) return json(409, { error: 'already' });
    if (have.length >= HALL_LAB_MAX) return json(409, { error: 'full' });
    const name = await ownerHallName(admin.id, env, deps);
    const res = await rest(env, deps, 'hall_entries', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({
        week: HALL_LAB,
        user_id: null,
        hero_id: heroId,
        status: 'approved',
        hero,
        picture: body.image,
        ...name,
        submitted_at: new Date(deps.now()).toISOString(),
      }),
    });
    return res.ok ? json(200, { ok: true }) : json(502, { error: 'could not save' });
  }
  if (request.method === 'POST' && action === 'admin-hall-lab-remove') {
    const body = await readJsonBody(request);
    const entry = typeof body?.entry === 'string' && UUID.test(body.entry) ? body.entry : '';
    if (!entry) return json(400, { error: 'entry' });
    const res = await rest(env, deps, `hall_entries?id=eq.${entry}&week=eq.${HALL_LAB}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
    return res.ok ? json(200, { ok: true }) : json(502, { error: 'could not save' });
  }

  // 👑 The owner sets the hall's winner right now (mostly while the app is new – to show what a winner looks like): any
  // hero in the hall this week or a lab hero becomes "last week's hero" until the week closes. No credits; a child's
  // hero also gives its child the crown. Replaces whatever was there (the confirm bubble says so).
  if (request.method === 'POST' && action === 'admin-hall-champion') {
    const body = await readJsonBody(request);
    const entry = typeof body?.entry === 'string' && UUID.test(body.entry) ? body.entry : '';
    if (!entry) return json(400, { error: 'entry' });
    const found = await rest(env, deps, `hall_entries?id=eq.${entry}&${hallWeekFilter(hallWeek(deps.now()))}&status=eq.approved&select=id,user_id,hero,nickname,emoji,submitted_at,duels,wins`);
    const row = found.ok ? ((await found.json()) as HallRow[])[0] : undefined;
    if (!row) return json(404, { error: 'not in the hall' });
    const week = previousHallWeek(deps.now());
    const res = await rest(env, deps, 'hall_winners?on_conflict=week', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({
        week,
        entry_id: row.id,
        user_id: row.user_id,
        hero: row.hero,
        nickname: row.nickname,
        emoji: row.emoji,
        submitted_at: row.submitted_at,
        duels: Number(row.duels ?? 0),
        wins: Number(row.wins ?? 0),
        status: 'approved',
        prize: 0,
        manual: true,
        decided_at: new Date(deps.now()).toISOString(),
      }),
    });
    closedWeeks.add(week);
    if (res.ok && row.user_id) await logActivity(env, deps, row.user_id, 'hall', `👑 נקבע ידנית כגיבור ההיכל · ${row.hero?.name ?? ''}`);
    return res.ok ? json(200, { ok: true }) : json(502, { error: 'could not save' });
  }
  // 👑 Take the shown winner off the top of the hall (and its crown).
  if (request.method === 'POST' && action === 'admin-hall-champion-clear') {
    const res = await rest(env, deps, `hall_winners?week=eq.${previousHallWeek(deps.now())}&status=eq.approved`, {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ status: 'skipped', decided_at: new Date(deps.now()).toISOString() }),
    });
    return res.ok ? json(200, { ok: true }) : json(502, { error: 'could not save' });
  }

  // ✅ / ❌ / 🗑️ on an entry from the admin page (the same steps as the Telegram buttons).
  if (request.method === 'POST' && action === 'admin-hall-entry') {
    const body = await readJsonBody(request);
    const entry = typeof body?.entry === 'string' && UUID.test(body.entry) ? body.entry : '';
    const decision = body?.decision as HallDecision;
    if (!entry || !HALL_DECISIONS.includes(decision)) return json(400, { error: 'entry' });
    const done = HALL_DONE[decision];
    const res = await rest(env, deps, `hall_entries?id=eq.${entry}&status=${done.from}&select=id,user_id,hero,status`, {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ status: done.to, reviewed_at: new Date(deps.now()).toISOString() }),
    });
    if (!res.ok) return json(502, { error: 'could not save' });
    const row = ((await res.json()) as Pick<HallRow, 'id' | 'user_id' | 'hero'>[])[0];
    if (row?.user_id) await logActivity(env, deps, row.user_id, 'hall', `🏛️ ${done.title} · ${row.hero?.name ?? ''}`);
    return json(200, { changed: Boolean(row), status: row ? done.to : undefined });
  }
  // 👑 The week's winner from the admin page: ✅ +credits & crown / ❌ not this week.
  if (request.method === 'POST' && action === 'admin-hall-winner') {
    const body = await readJsonBody(request);
    const week = typeof body?.week === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.week) ? body.week : '';
    const decision = body?.decision as HallWinDecision;
    if (!week || !HALL_WIN_DECISIONS.includes(decision)) return json(400, { error: 'winner' });
    const done = await decideHallWinner(week, decision, env, deps);
    return done.ok ? json(200, { changed: done.changed, text: done.text }) : json(502, { error: 'could not save' });
  }

  if (request.method === 'GET' && action === 'admin-purchases') {
    const rows = await restJson(env, deps, 'purchases?select=id,user_id,product_id,credits,test,order_id,created_at&order=id.desc&limit=300');
    return json(200, { rows });
  }

  if (request.method === 'GET' && action === 'admin-funnel') {
    const days = Math.min(90, Math.max(1, Math.floor(Number(url.searchParams.get('days')) || 14)));
    const since = new Date(deps.now() - days * 24 * 60 * 60_000).toISOString();
    const rows = (await restJson(
      env,
      deps,
      `activity?select=user_id,detail&kind=eq.funnel&created_at=gte.${encodeURIComponent(since)}&limit=100000`,
    )) as { user_id: string | null; detail: string | null }[];
    return json(200, { days, steps: funnelCounts(rows) });
  }

  if (request.method === 'GET' && action === 'admin-sources') {
    const days = Math.min(90, Math.max(1, Math.floor(Number(url.searchParams.get('days')) || 30)));
    const since = encodeURIComponent(new Date(deps.now() - days * 24 * 60 * 60_000).toISOString());
    const [sources, joined] = (await Promise.all([
      restJson(env, deps, `activity?select=user_id,detail&kind=eq.source&created_at=gte.${since}&order=id.asc&limit=100000`),
      restJson(env, deps, `activity?select=user_id&kind=eq.approved&detail=like.${encodeURIComponent('משתמש חדש*')}&created_at=gte.${since}&limit=100000`),
    ])) as [{ user_id: string | null; detail: string | null }[], { user_id: string | null }[]];
    const newUsers = new Set(joined.map((r) => r.user_id).filter(Boolean)).size;
    return json(200, { days, newUsers, sources: sourceCounts(sources) });
  }

  if (request.method === 'GET' && action === 'admin-user') {
    const user = uuidParam(url, 'user');
    if (!user) return json(400, { error: 'user required' });
    const offset = Math.max(0, Math.floor(Number(url.searchParams.get('offset')) || 0));
    const [heroes, stories, coloring] = await Promise.all([
      restJson(env, deps, `heroes?user_id=eq.${user}&select=data,updated_at&order=updated_at.desc&limit=24&offset=${offset}`),
      restJson(env, deps, `stories?user_id=eq.${user}&select=id,hero_id,updated_at,title:data->>title&order=updated_at.desc&limit=200`),
      restJson(env, deps, `coloring_pages?user_id=eq.${user}&select=hero_id`),
    ]);
    return json(200, { heroes, stories, coloring });
  }

  if (request.method === 'GET' && action === 'admin-story') {
    const id = idParam(url, 'id');
    if (!id) return json(400, { error: 'id required' });
    const rows = (await restJson(env, deps, `stories?id=eq.${id}&select=data`)) as { data: unknown }[];
    return rows[0] ? json(200, { story: rows[0].data }) : json(404, { error: 'not found' });
  }

  if (request.method === 'GET' && action === 'admin-coloring') {
    const user = uuidParam(url, 'user');
    const hero = idParam(url, 'hero');
    if (!user || !hero) return json(400, { error: 'user and hero required' });
    const rows = (await restJson(env, deps, `coloring_pages?user_id=eq.${user}&hero_id=eq.${hero}&select=url`)) as { url: string }[];
    return rows[0] ? json(200, { url: rows[0].url }) : json(404, { error: 'not found' });
  }

  if (request.method === 'POST' && action === 'admin-config') {
    const input = await readJsonBody(request);
    if (!input) return json(400, { error: 'invalid JSON' });
    const config = sanitizeConfig(input, env);
    const res = await rest(env, deps, 'app_config', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ id: 'main', value: config, updated_at: new Date(deps.now()).toISOString() }),
    });
    if (!res.ok) return json(502, { error: 'could not save' });
    configCache = { value: config, exp: deps.now() + 30_000 };
    await logActivity(env, deps, admin.id, 'admin', 'עדכון הגדרות ותוכן');
    return json(200, { config });
  }

  if (request.method === 'POST' && action === 'admin-access') {
    const input = await readJsonBody(request);
    const user = typeof input?.user === 'string' && UUID.test(input.user) ? input.user : '';
    if (!input || !user || typeof input.approved !== 'boolean') return json(400, { error: 'user and approved required' });
    if (user === admin.id) return json(400, { error: 'the owner always has access' });
    if (!(await updateProfile(user, { approved: input.approved, blocked: !input.approved }, env, deps))) return json(502, { error: 'could not save' });
    approvedCache.delete(user);
    if (!input.approved) await removeFromHall(user, env, deps);
    await logActivity(env, deps, user, input.approved ? 'approved' : 'blocked', 'דף הניהול');
    return json(200, { ok: true });
  }

  if (request.method === 'POST' && action === 'admin-credits') {
    const input = await readJsonBody(request);
    const user = typeof input?.user === 'string' && UUID.test(input.user) ? input.user : '';
    const mode = input?.mode === 'set' ? 'set' : input?.mode === 'add' ? 'add' : '';
    const amount = Math.round(Number(input?.amount));
    if (!input || !user || !mode || !Number.isFinite(amount) || Math.abs(amount) > 100_000 || (mode === 'set' && amount < 0)) {
      return json(400, { error: 'user, mode (add / set) and amount required' });
    }
    // "set" is a gift only by what it adds: the balance before tells how much that is.
    const before = mode === 'set' ? (await loadProfile(user, env, deps))?.credits : undefined;
    const balance = await rpcNumber(env, deps, mode === 'set' ? 'set_credits' : 'add_credits', { uid: user, amount });
    if (balance === null) return json(502, { error: 'could not save' });
    if (balance < 0) return json(404, { error: 'no such user' });
    // The kid sees "🎉 קיבלתם N קרדיטים!" next time the app checks (not for the owner's own balance).
    const added = mode === 'set' ? (typeof before === 'number' ? balance - before : 0) : amount;
    if (user !== admin.id) await noteCreditGift(user, added, env, deps);
    const what = mode === 'set' ? `נקבע ל-${amount}` : `${amount >= 0 ? '+' : ''}${amount}`;
    await logActivity(env, deps, user, 'credits', `${what} · מנהל · יתרה ${balance}`);
    return json(200, { credits: balance });
  }

  return json(404, { error: 'unknown action' });
}

/** Framework-free router (unit tested); the Vercel exports below pass the real environment in. */
export async function handleLab(request: Request, env: LabEnv, deps: LabDeps = { fetch, now: Date.now }): Promise<Response> {
  const action = new URL(request.url).searchParams.get('action') ?? 'status';
  try {
    if (request.method === 'GET' && action === 'status') return await status(request, env, deps);
    if (request.method === 'GET' && action === 'approve') return await approve(request, env, deps);
    if (request.method === 'POST' && action === 'request-access') return await requestAccess(request, env, deps);
    if (request.method === 'POST' && action === 'generate') return await generate(request, env, deps);
    if (request.method === 'GET' && action === 'config') return await getConfig(request, env, deps);
    if (request.method === 'GET' && action === 'credits') return await getCredits(request, env, deps);
    if (request.method === 'POST' && action === 'credit-gift-seen') return await creditGiftSeen(request, env, deps);
    if (request.method === 'POST' && action === 'hero-created') return await heroCreated(request, env, deps);
    if (request.method === 'POST' && action === 'story-created') return await storyCreated(request, env, deps);
    if (request.method === 'POST' && action === 'report') return await report(request, env, deps);
    if (request.method === 'POST' && action === 'delete-account') return await deleteAccount(request, env, deps);
    if (request.method === 'POST' && action === 'request-credits') return await requestCredits(request, env, deps);
    if (request.method === 'GET' && action === 'grant-credits') return await grantCredits(request, env, deps);
    if (request.method === 'POST' && action === 'client-error') return await clientError(request, env, deps);
    if (request.method === 'POST' && action === 'purchase') return await purchase(request, env, deps);
    if (request.method === 'POST' && action === 'funnel') return await funnel(request, env, deps);
    if (request.method === 'POST' && action === 'kept-done') return await keptDone(request, env, deps);
    if (request.method === 'GET' && action === 'hall') return await hall(request, env, deps);
    if (request.method === 'GET' && action === 'hall-picture') return await hallPicture(request, env, deps);
    if (request.method === 'POST' && action === 'hall-submit') return await hallSubmit(request, env, deps);
    if (request.method === 'GET' && action === 'hall-review') return await hallReview(request, env, deps);
    if (request.method === 'POST' && action === 'hall-duel') return await hallDuel(request, env, deps);
    if (request.method === 'POST' && action === 'hall-vote') return await hallVote(request, env, deps);
    if (request.method === 'GET' && action === 'hall-voice') return await hallVoice(request, env, deps);
    if (request.method === 'GET' && action === 'hall-winner') return await hallWinner(request, env, deps);
    if (request.method === 'GET' && action === 'hall-close') return await hallClose(request, env, deps);
    if (action.startsWith('admin-')) return await adminAction(action, request, env, deps);
    return json(404, { error: 'unknown action' });
  } catch {
    return json(500, { error: 'server error' });
  }
}

export function GET(request: Request): Promise<Response> {
  return handleLab(request, process.env);
}

export function POST(request: Request): Promise<Response> {
  return handleLab(request, process.env);
}
