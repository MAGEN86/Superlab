import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

/**
 * The lab's server (one Vercel Function, /api/lab). Secrets live ONLY here.
 *
 *  GET  /api/lab?action=status                       → { ai, signedIn, approved }
 *  POST /api/lab?action=request-access               → new user: Telegram alert to the owner (once) → { approved }
 *  GET  /api/lab?action=approve&user=…&sig=…         → owner's Telegram button: approves the user (HTML page)
 *  POST /api/lab?action=generate&model=…             → one Gemini `generateContent` call (approved users only)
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
 * TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, APPROVE_SECRET, ADMIN_EMAIL (auto-approved),
 * optional GEMINI_ALLOWED_MODELS, MAX_REQUESTS_PER_MINUTE (30), MAX_IMAGES_PER_DAY (40).
 */

export type LabEnv = Record<string, string | undefined>;

export interface LabDeps {
  fetch: typeof fetch;
  now: () => number;
}

interface SessionUser {
  id: string;
  email: string;
  name: string;
}

interface Profile {
  approved: boolean;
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
  const data = (await res.json()) as { id?: string; email?: string; user_metadata?: { full_name?: string; name?: string } };
  if (!data.id) return null;
  const user = { id: data.id, email: data.email ?? '', name: data.user_metadata?.full_name || data.user_metadata?.name || data.email || '' };
  sessionCache.set(token, { user, exp: deps.now() + 60_000 });
  return user;
}

async function loadProfile(userId: string, env: LabEnv, deps: LabDeps): Promise<Profile | null> {
  const res = await deps.fetch(`${supabaseUrl(env)}/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}&select=approved,notified_at,email,name`, {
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

async function sendTelegram(env: LabEnv, deps: LabDeps, text: string, buttonText: string, buttonUrl: string): Promise<boolean> {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) return false;
  const res = await deps.fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: env.TELEGRAM_CHAT_ID,
      text,
      reply_markup: { inline_keyboard: [[{ text: buttonText, url: buttonUrl }]] },
    }),
  });
  return res.ok;
}

/* ---------- limits (memory of one server instance) ---------- */
const minuteHits = new Map<string, number[]>();
const imagesPerDay = new Map<string, number>();

export function resetLabState(): void {
  minuteHits.clear();
  imagesPerDay.clear();
  sessionCache.clear();
  approvedCache.clear();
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

const intEnv = (value: string | undefined, fallback: number) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
};

const isImageRequest = (model: string, body: Record<string, unknown>) => {
  const modalities = (body.generationConfig as { responseModalities?: unknown } | undefined)?.responseModalities;
  return /image/i.test(model) || (Array.isArray(modalities) && modalities.includes('IMAGE'));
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
  if (env.ADMIN_EMAIL && user.email && user.email.toLowerCase() === env.ADMIN_EMAIL.toLowerCase()) {
    await updateProfile(user.id, { approved: true }, env, deps);
    return json(200, { approved: true });
  }

  // Tell the owner once (Telegram, with an approve button).
  if (!profile.notified_at && env.APPROVE_SECRET) {
    const origin = new URL(request.url).origin;
    const link = `${origin}/api/lab?action=approve&user=${encodeURIComponent(user.id)}&sig=${approveSignature(user.id, env.APPROVE_SECRET)}`;
    const sent = await sendTelegram(
      env,
      deps,
      `🧪 בקשת כניסה חדשה למעבדת גיבורי-העל\n👤 ${user.name}\n✉️ ${user.email}\n\nלאשר כניסה?`,
      '✅ לאשר כניסה',
      link,
    );
    if (sent) await updateProfile(user.id, { notified_at: new Date(deps.now()).toISOString() }, env, deps);
  }
  return json(200, { approved: false });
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
  if (!profile.approved && !(await updateProfile(userId, { approved: true }, env, deps))) {
    return html(500, '😕 משהו השתבש', 'נסו ללחוץ שוב בעוד רגע.');
  }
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

  const url = new URL(request.url);
  const model = url.searchParams.get('model') ?? '';
  const method = url.searchParams.get('method') ?? 'generateContent';
  if (method !== 'generateContent' || !allowedModels(env).has(model)) return json(400, { error: 'model or method not allowed' });
  if (overMinuteLimit(visitor, deps.now(), intEnv(env.MAX_REQUESTS_PER_MINUTE, 30))) return json(429, { error: 'too many requests, try again in a minute' });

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
  const imageCap = open ? intEnv(env.MAX_IMAGES_PER_DAY_OPEN, 20) : intEnv(env.MAX_IMAGES_PER_DAY, 40);
  if (isImageRequest(model, body) && !takeImage(deps.now(), imageCap)) {
    return json(429, { error: 'daily picture limit reached' });
  }

  try {
    const upstream = await deps.fetch(`${GOOGLE}/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
    return new Response(await upstream.text(), {
      status: upstream.status,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  } catch {
    return json(504, { error: 'AI took too long' });
  }
}

/** Framework-free router (unit tested); the Vercel exports below pass the real environment in. */
export async function handleLab(request: Request, env: LabEnv, deps: LabDeps = { fetch, now: Date.now }): Promise<Response> {
  const action = new URL(request.url).searchParams.get('action') ?? 'status';
  try {
    if (request.method === 'GET' && action === 'status') return await status(request, env, deps);
    if (request.method === 'GET' && action === 'approve') return await approve(request, env, deps);
    if (request.method === 'POST' && action === 'request-access') return await requestAccess(request, env, deps);
    if (request.method === 'POST' && action === 'generate') return await generate(request, env, deps);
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
