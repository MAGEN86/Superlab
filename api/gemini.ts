import { createHash, timingSafeEqual } from 'node:crypto';

/**
 * Safe AI server (Vercel Function at /api/gemini).
 *
 * The Gemini API key lives ONLY here, in the server environment – it never reaches the browser.
 *  - GET  /api/gemini                      → status: is AI configured, is the family code right?
 *  - POST /api/gemini?model=…&method=…      → forwards one Gemini `generateContent` call.
 *
 * Protection:
 *  - Family code (FAMILY_CODE env) required for every AI call – strangers get demo mode in the app.
 *  - Only the app's own models (allowlist) and only `generateContent`.
 *  - Only the request fields the app uses; size limit; timeout.
 *  - Per-visitor rate limit and a daily image cap (best effort: per server instance).
 *    The real money limit is the budget cap in Google Cloud billing (see DEPLOY.md).
 *
 * Environment (Vercel → Project → Settings → Environment Variables):
 *  GEMINI_API_KEY (required), FAMILY_CODE (required), optional GEMINI_ALLOWED_MODELS (comma list),
 *  MAX_REQUESTS_PER_MINUTE (default 30), MAX_IMAGES_PER_DAY (default 40).
 *  The VITE_GEMINI_*_MODEL names are reused as the default model allowlist.
 */

export type ProxyEnv = Record<string, string | undefined>;

export interface ProxyDeps {
  fetch: typeof fetch;
  now: () => number;
}

const GOOGLE = 'https://generativelanguage.googleapis.com/v1beta/models';
const MAX_BODY_BYTES = 5 * 1024 * 1024;
const UPSTREAM_TIMEOUT_MS = 55_000;
/** Only these request fields are forwarded (whatever else a client sends is dropped). */
const ALLOWED_FIELDS = ['contents', 'generationConfig', 'systemInstruction', 'safetySettings'] as const;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

const digest = (value: string) => createHash('sha256').update(value).digest();

/** Constant-time comparison of the family code. */
export function codeMatches(given: string | null, expected: string | undefined): boolean {
  if (!given || !expected) return false;
  return timingSafeEqual(digest(given), digest(expected));
}

export function allowedModels(env: ProxyEnv): Set<string> {
  const list = env.GEMINI_ALLOWED_MODELS
    ? env.GEMINI_ALLOWED_MODELS.split(',')
    : [env.VITE_GEMINI_TEXT_MODEL, env.VITE_GEMINI_TEXT_FALLBACK_MODEL, env.VITE_GEMINI_IMAGE_MODEL, env.VITE_GEMINI_TTS_MODEL];
  return new Set(list.map((m) => m?.trim()).filter((m): m is string => Boolean(m)));
}

const isImageRequest = (model: string, body: Record<string, unknown>) => {
  const modalities = (body.generationConfig as { responseModalities?: unknown } | undefined)?.responseModalities;
  return /image/i.test(model) || (Array.isArray(modalities) && modalities.includes('IMAGE'));
};

/* ---------- best-effort limits (memory of one server instance) ---------- */
const minuteHits = new Map<string, number[]>();
const imagesPerDay = new Map<string, number>();

export function resetLimits(): void {
  minuteHits.clear();
  imagesPerDay.clear();
}

function overMinuteLimit(ip: string, now: number, limit: number): boolean {
  const recent = (minuteHits.get(ip) ?? []).filter((t) => now - t < 60_000);
  recent.push(now);
  minuteHits.set(ip, recent);
  return recent.length > limit;
}

function takeImage(now: number, limit: number): boolean {
  const day = new Date(now).toISOString().slice(0, 10);
  const used = imagesPerDay.get(day) ?? 0;
  if (used >= limit) return false;
  imagesPerDay.clear(); // keep only today
  imagesPerDay.set(day, used + 1);
  return true;
}

const intEnv = (value: string | undefined, fallback: number) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
};

/** Framework-free handler (unit tested); the Vercel exports below just pass the real environment in. */
export async function handleGeminiProxy(request: Request, env: ProxyEnv, deps: ProxyDeps = { fetch, now: Date.now }): Promise<Response> {
  const configured = Boolean(env.GEMINI_API_KEY && env.FAMILY_CODE);
  const codeOk = codeMatches(request.headers.get('x-family-code'), env.FAMILY_CODE);

  if (request.method === 'GET') return json(200, { ai: configured, codeOk: configured && codeOk });
  if (request.method !== 'POST') return json(405, { error: 'method not allowed' });
  if (!configured) return json(503, { error: 'AI is not configured on the server' });
  if (!codeOk) return json(401, { error: 'family code required' });

  const url = new URL(request.url);
  const model = url.searchParams.get('model') ?? '';
  const method = url.searchParams.get('method') ?? 'generateContent';
  if (method !== 'generateContent' || !allowedModels(env).has(model)) return json(400, { error: 'model or method not allowed' });

  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  if (overMinuteLimit(ip, deps.now(), intEnv(env.MAX_REQUESTS_PER_MINUTE, 30))) return json(429, { error: 'too many requests, try again in a minute' });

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

  if (isImageRequest(model, body) && !takeImage(deps.now(), intEnv(env.MAX_IMAGES_PER_DAY, 40))) {
    return json(429, { error: 'daily picture limit reached' });
  }

  try {
    const upstream = await deps.fetch(`${GOOGLE}/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY! },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
    // Pass Google's answer (and status: 429 / 503 drive the app's fallbacks) – never the key.
    return new Response(await upstream.text(), {
      status: upstream.status,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  } catch {
    return json(504, { error: 'AI took too long' });
  }
}

export function GET(request: Request): Promise<Response> {
  return handleGeminiProxy(request, process.env);
}

export function POST(request: Request): Promise<Response> {
  return handleGeminiProxy(request, process.env);
}
