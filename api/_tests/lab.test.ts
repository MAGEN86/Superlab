import { createVerify, generateKeyPairSync } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CREDIT_PACKS as APP_PACKS } from '../../src/data/creditPacks.ts';
import { HALL_QUESTIONS as APP_QUESTIONS } from '../../src/data/hallQuestions.ts';
import { DEFAULT_VOICES as APP_DEFAULT_VOICES, TTS_VOICES as APP_VOICES } from '../../src/data/ttsVoices.ts';
import { COLORING_PAGE_ANCHOR } from '../../src/data/coloringAnchor.ts';
import { allowedModels, approveSignature, DEFAULT_VOICES, TTS_VOICES, HALL_LAB, HALL_LAB_MAX, HALL_WIN_CREDITS, HALL_WIN_MIN_DUELS, hallWinSignature, pickWinner, previousHallWeek, cleanHallHero, cleanSource, HALL_QUESTIONS, hallSignature, hallWeek, israelDay, pickDuel, COLORING_ANCHOR, CREDIT_PACKS, creditSignature, escapeHtml, funnelCounts, handleLab, isImageRequest, paidLine, playServiceAccount, isGoogleAccountProblem, resetLabState, sanitizeConfig, sourceCounts, type LabDeps, type LabEnv } from '../lab.ts';

const ENV: LabEnv = {
  GEMINI_API_KEY: 'gemini-secret',
  SUPABASE_URL: 'https://db.test',
  SUPABASE_SERVICE_ROLE_KEY: 'service-secret',
  TELEGRAM_BOT_TOKEN: 'bot-token',
  TELEGRAM_CHAT_ID: '123',
  APPROVE_SECRET: 'approve-secret',
  ADMIN_EMAIL: 'owner@test.com',
  VITE_GEMINI_TEXT_MODEL: 'text-model',
  VITE_GEMINI_IMAGE_MODEL: 'gemini-image-model',
  MAX_REQUESTS_PER_MINUTE: '5',
  MAX_IMAGES_PER_DAY: '2',
};

interface FakeDb {
  users: Record<string, { id: string; email: string; name: string; provider?: string }>;
  profiles: Record<string, { approved: boolean; notified_at: string | null; email: string; name: string; credits?: number; welcome_given?: boolean; credit_request_at?: string | null; blocked?: boolean; credit_gift?: number }>;
  telegram: { text: string; url: string; urls: string[]; chat?: string }[];
  google: string[];
  activity: { user_id: string; kind: string; detail: string | null; created_at?: string }[];
  photos: { caption: string; type: string; size: number; buttons?: { text: string; url: string }[] }[];
  config: unknown;
  /** Make the next calls fail: Google returns 503 / the database is down. */
  failGoogle?: 'error' | 'db';
  /** Google answers with this error instead (e.g. out of budget). */
  googleReply?: { status: number; body: string };
  /** Google Play: purchases by token, calls to it, the recorded purchases (unique tokens). */
  play?: Record<string, { purchaseState?: number; acknowledgementState?: number; consumptionState?: number; orderId?: string; purchaseType?: number }>;
  playCalls?: string[];
  purchases?: { uid: string; token: string; product: string; amount: number; is_test: boolean }[];
  /** The last JWT sent for a Play access token. */
  playJwt?: string;
  /** Telegram is down: every sendMessage throws (network) or answers this status; tries are counted. */
  telegramDown?: 'throw' | number;
  telegramTries?: number;
  /** kept_pictures rows by "<user>|<key>"; undefined = the table is not there yet (404). */
  kept?: Record<string, { status: string; response: string | null; created_at: string }>;
  /** 🏛️ hall_entries rows; undefined = the table is not there yet (404). */
  hall?: ({ id?: string; status?: string } & Record<string, unknown>)[];
  /** ⚔️ hall_duels rows. */
  duels?: Record<string, unknown>[];
  voices?: { lang: string; question: string; version: string; audio: string }[];
  /** 👑 hall_winners rows; undefined = the table is not there yet (404). */
  winners?: Record<string, unknown>[];
  /** 🧑‍🔬 lab_profiles data by user id. */
  labProfiles?: Record<string, Record<string, unknown>>;
}

/** PostgREST-like filters of a URL (col=eq.x / col=in.(a,b)) applied to a row. */
function matchesFilters(url: string, row: Record<string, unknown>): boolean {
  const query = new URL(url).searchParams;
  for (const [col, raw] of query) {
    if (['select', 'order', 'limit', 'on_conflict'].includes(col)) continue;
    const value = row[col];
    if (raw.startsWith('eq.')) {
      const want = raw.slice(3);
      const same = col.endsWith('_at') ? Date.parse(String(value)) === Date.parse(want) : String(value) === want;
      if (!same) return false;
    } else if (raw.startsWith('in.(')) {
      if (!raw.slice(4, -1).split(',').includes(String(value))) return false;
    } else if (raw === 'is.null') {
      if (value !== null && value !== undefined) return false;
    }
  }
  return true;
}

/** Fake Supabase + Telegram + Google behind one fetch. */
function fakeServices(db: FakeDb) {
  return vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
    const url = String(input);
    const headers = (init?.headers ?? {}) as Record<string, string>;
    if (url === 'https://db.test/auth/v1/user') {
      const token = headers.Authorization?.replace('Bearer ', '') ?? '';
      const user = db.users[token];
      return user
        ? Response.json({ id: user.id, email: user.email, user_metadata: { full_name: user.name }, app_metadata: { provider: user.provider ?? 'google' } })
        : new Response('{}', { status: 401 });
    }
    if (url.startsWith('https://db.test/rest/v1/profiles')) {
      expect(headers.apikey).toBe('service-secret');
      const id = decodeURIComponent(/id=eq\.([^&]+)/.exec(url)?.[1] ?? '');
      if (init?.method === 'PATCH') {
        // like PostgREST: an extra filter (…&credit_request_at=eq.X) updates the row only while it matches
        const want = /credit_request_at=eq\.([^&]+)/.exec(url)?.[1];
        const row = db.profiles[id];
        const matches = row && (want === undefined || (row.credit_request_at != null && Date.parse(row.credit_request_at) === Date.parse(decodeURIComponent(want))));
        if (matches) Object.assign(row, JSON.parse(init.body as string));
        return headers.Prefer?.includes('return=representation') ? Response.json(matches ? [{ id }] : []) : new Response(null, { status: 204 });
      }
      if (init?.method === 'POST') {
        const row = JSON.parse(init.body as string);
        db.profiles[row.id] ??= { approved: false, notified_at: null, email: row.email, name: row.name };
        return new Response(null, { status: 201 });
      }
      return Response.json(db.profiles[id] ? [db.profiles[id]] : []);
    }
    if (url === 'https://db.test/rest/v1/activity') {
      expect(headers.apikey).toBe('service-secret');
      db.activity.push({ ...JSON.parse(init?.body as string), created_at: new Date(deps.now()).toISOString() });
      return new Response(null, { status: 201 });
    }
    if (url.startsWith('https://db.test/rest/v1/activity?')) {
      // the user's last visit
      const uid = decodeURIComponent(/user_id=eq\.([^&]+)/.exec(url)?.[1] ?? '');
      const visits = db.activity.filter((a) => a.user_id === uid && a.kind === 'visit');
      return Response.json(visits.slice(-1).map((a) => ({ created_at: a.created_at })));
    }
    if (url === 'https://db.test/rest/v1/rpc/images_today') {
      const { uid } = JSON.parse(init?.body as string);
      return Response.json(db.activity.filter((a) => a.user_id === uid && a.kind === 'ai-image').length);
    }
    const rpc = /\/rest\/v1\/rpc\/(spend_credits|add_credits|set_credits|grant_welcome)$/.exec(url)?.[1];
    if (rpc) {
      if (db.failGoogle === 'db') return new Response('{}', { status: 500 });
      const { uid, amount } = JSON.parse(init?.body as string) as { uid: string; amount: number };
      const p = db.profiles[uid];
      if (!p) return Response.json(-1);
      const have = p.credits ?? 0;
      if (rpc === 'spend_credits') {
        if (have < amount) return Response.json(-1);
        p.credits = have - amount;
      } else if (rpc === 'add_credits') p.credits = Math.max(0, have + amount);
      else if (rpc === 'set_credits') p.credits = Math.max(0, amount);
      else {
        if (p.welcome_given) return Response.json(-1);
        p.credits = have + amount;
        p.welcome_given = true;
      }
      return Response.json(p.credits);
    }
    const giftRpc = /\/rest\/v1\/rpc\/(note_credit_gift|seen_credit_gift)$/.exec(url)?.[1];
    if (giftRpc) {
      const { uid, amount } = JSON.parse(init?.body as string) as { uid: string; amount: number };
      const p = db.profiles[uid];
      if (!p) return Response.json(-1);
      p.credit_gift = Math.max(0, (p.credit_gift ?? 0) + (giftRpc === 'note_credit_gift' ? amount : -amount));
      return Response.json(p.credit_gift);
    }
    if (url === 'https://db.test/rest/v1/rpc/delete_account') {
      const { uid } = JSON.parse(init?.body as string) as { uid: string };
      if (!db.profiles[uid]) return Response.json(false);
      delete db.profiles[uid];
      for (const [token, u] of Object.entries(db.users)) if (u.id === uid) delete db.users[token];
      return Response.json(true);
    }
    if (url === 'https://db.test/rest/v1/rpc/admin_overview') return Response.json({ users: 2 });
    if (url === 'https://db.test/rest/v1/rpc/admin_user_stats') return Response.json([{ id: 'kid-1' }]);
    if (url.startsWith('https://db.test/rest/v1/hall_voices')) {
      db.voices ??= [];
      if (init?.method === 'POST') {
        const row = JSON.parse(init.body as string);
        db.voices = [...db.voices.filter((v) => !(v.lang === row.lang && v.question === row.question)), row];
        return new Response(null, { status: 201 });
      }
      const q = new URL(url).searchParams;
      const eq = (name: string) => q.get(name)?.replace(/^eq\./, '');
      return Response.json(db.voices.filter((v) => (!eq('lang') || v.lang === eq('lang')) && (!eq('question') || v.question === eq('question'))));
    }
    if (url.startsWith('https://db.test/rest/v1/app_config')) {
      expect(headers.apikey).toBe('service-secret');
      if (init?.method === 'POST') {
        db.config = JSON.parse(init.body as string).value;
        return new Response(null, { status: 201 });
      }
      return Response.json(db.config ? [{ value: db.config }] : []);
    }
    if (url.startsWith('https://api.telegram.org/botbot-token/sendMessage') && db.telegramDown) {
      db.telegramTries = (db.telegramTries ?? 0) + 1;
      if (db.telegramDown === 'throw') throw new TypeError('fetch failed');
      return Response.json({ ok: false, description: 'Too Many Requests' }, { status: db.telegramDown });
    }
    if (url.startsWith('https://api.telegram.org/botbot-token/sendMessage')) {
      const body = JSON.parse(init?.body as string);
      const row = (body.reply_markup?.inline_keyboard?.[0] ?? []) as { url: string }[];
      db.telegram.push({ text: body.text, url: row[0]?.url ?? '', urls: row.map((b) => b.url), chat: String(body.chat_id) });
      return Response.json({ ok: true });
    }
    if (url === 'https://api.telegram.org/botbot-token/sendPhoto') {
      const form = init?.body as FormData;
      expect(form.get('chat_id')).toBe('123');
      const photo = form.get('photo') as File;
      const markup = form.get('reply_markup');
      const buttons = markup ? ((JSON.parse(String(markup)).inline_keyboard[0] ?? []) as { text: string; url: string }[]) : [];
      db.photos.push({ caption: String(form.get('caption')), type: photo.type, size: photo.size, buttons });
      return Response.json({ ok: true });
    }
    if (url === 'https://oauth2.googleapis.com/token') {
      db.playJwt = new URLSearchParams(init?.body as string).get('assertion') ?? '';
      return Response.json({ access_token: 'play-access', expires_in: 3600 });
    }
    if (url.startsWith('https://androidpublisher.googleapis.com/')) {
      expect(headers.Authorization).toBe('Bearer play-access');
      (db.playCalls ??= []).push(`${init?.method ?? 'GET'} ${url.split('/tokens/')[1]}`);
      if (init?.method === 'POST') return new Response(null, { status: 204 });
      const token = decodeURIComponent(url.split('/tokens/')[1]);
      const found = db.play?.[token];
      return found ? Response.json(found) : new Response('{}', { status: 404 });
    }
    if (url === 'https://db.test/rest/v1/rpc/record_purchase') {
      const args = JSON.parse(init?.body as string) as { uid: string; token: string; product: string; amount: number; is_test: boolean };
      const p = db.profiles[args.uid];
      if (!p) return Response.json(-1);
      db.purchases ??= [];
      if (db.purchases.some((x) => x.token === args.token)) return Response.json(-2);
      db.purchases.push(args);
      p.credits = (p.credits ?? 0) + args.amount;
      return Response.json(p.credits);
    }
    if (url.startsWith('https://generativelanguage.googleapis.com/')) {
      expect(headers['x-goog-api-key']).toBe('gemini-secret');
      db.google.push(url);
      if (db.failGoogle === 'error') return new Response('{"error":"busy"}', { status: 503 });
      if (db.googleReply) return new Response(db.googleReply.body, { status: db.googleReply.status });
      if (/image/.test(url)) return Response.json({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: 'QUJD' } }] } }] });
      return Response.json({ candidates: [] });
    }
    if (url.startsWith('https://db.test/rest/v1/kept_pictures')) {
      if (!db.kept) return new Response('{"message":"relation does not exist"}', { status: 404 });
      const uid = /user_id=eq\.([^&]+)/.exec(url)?.[1];
      const key = decodeURIComponent(/[?&]key=eq\.([^&]+)/.exec(url)?.[1] ?? '');
      if (init?.method === 'POST') {
        const row = JSON.parse(init.body as string) as { user_id: string; key: string; status: string };
        const id = `${row.user_id}|${row.key}`;
        if (db.kept[id]) return Response.json([]);
        db.kept[id] = { status: row.status, response: null, created_at: new Date(deps.now()).toISOString() };
        return Response.json([row], { status: 201 });
      }
      if (init?.method === 'PATCH') {
        Object.assign(db.kept[`${uid}|${key}`], JSON.parse(init.body as string));
        return new Response(null, { status: 204 });
      }
      if (init?.method === 'DELETE') {
        const job = /key\.eq\.([^,]+),key\.like\.[^)]+\)/.exec(decodeURIComponent(url))?.[1];
        const before = /created_at=lt\.([^&]+)/.exec(url)?.[1];
        for (const [id, row] of Object.entries(db.kept)) {
          const [rowUser, rowKey] = id.split('|');
          const gone = before
            ? row.created_at < decodeURIComponent(before)
            : rowUser === uid && (job ? rowKey === job || rowKey.startsWith(`${job}-`) : rowKey === key);
          if (gone) delete db.kept[id];
        }
        return new Response(null, { status: 204 });
      }
      const row = db.kept[`${uid}|${key}`];
      return Response.json(row ? [row] : []);
    }
    if (url.startsWith('https://db.test/rest/v1/hall_duels')) {
      db.duels ??= [];
      if (init?.method === 'POST') {
        const row = { id: `d000000${db.duels.length + 1}-0000-4000-8000-000000000000`.slice(-36), pick: null, counted: false, ...JSON.parse(init.body as string) };
        db.duels.push(row);
        return Response.json([row], { status: 201 });
      }
      const rows = db.duels.filter((r) => matchesFilters(url, r));
      if (init?.method === 'PATCH') rows.forEach((r) => Object.assign(r, JSON.parse(init.body as string)));
      return Response.json(rows);
    }
    if (url === 'https://db.test/rest/v1/rpc/hall_add_result') {
      const { duel } = JSON.parse(init!.body as string) as { duel: string };
      const d = db.duels?.find((r) => r.id === duel);
      if (d?.counted && d.pick)
        for (const e of db.hall ?? [])
          if ((e.id === d.a || e.id === d.b) && e.status === 'approved') {
            e.duels = Number(e.duels ?? 0) + 1;
            e.wins = Number(e.wins ?? 0) + (e.id === d.pick ? 1 : 0);
          }
      return new Response(null, { status: 204 });
    }
    if (url.startsWith('https://db.test/rest/v1/hall_winners')) {
      if (!db.winners) return new Response('{"message":"relation does not exist"}', { status: 404 });
      if (init?.method === 'POST') {
        const row = JSON.parse(init.body as string) as Record<string, unknown>;
        const old = db.winners.find((w) => w.week === row.week);
        if (old && url.includes('on_conflict')) {
          Object.assign(old, row); // merge-duplicates
          return Response.json([old], { status: 201 });
        }
        if (old) return Response.json([], { status: 201 }); // ignore-duplicates
        db.winners.push(row);
        return Response.json([row], { status: 201 });
      }
      const rows = db.winners.filter((r) => matchesFilters(url, r));
      if (init?.method === 'PATCH') {
        rows.forEach((r) => Object.assign(r, JSON.parse(init.body as string)));
        return Response.json(rows);
      }
      return Response.json(rows);
    }
    if (url.startsWith('https://db.test/rest/v1/hall_entries')) {
      expect(headers.apikey).toBe('service-secret');
      if (!db.hall) return new Response('{"message":"relation does not exist"}', { status: 404 });
      if (init?.method === 'POST') {
        const row = JSON.parse(init.body as string) as Record<string, unknown>;
        const old = url.includes('on_conflict') ? db.hall.find((r) => r.week === row.week && r.user_id === row.user_id) : undefined;
        if (old) Object.assign(old, row);
        else db.hall.push({ id: `0000000${db.hall.length + 1}-0000-4000-8000-000000000000`.slice(-36), ...row });
        return Response.json([old ?? db.hall.at(-1)], { status: 201 });
      }
      const rows = db.hall.filter((r) => matchesFilters(url, r));
      if (init?.method === 'DELETE') {
        db.hall = db.hall.filter((r) => !rows.includes(r));
        return new Response(null, { status: 204 });
      }
      if (init?.method === 'PATCH') {
        rows.forEach((r) => Object.assign(r, JSON.parse(init.body as string)));
        return headers.Prefer?.includes('return=representation') ? Response.json(rows) : new Response(null, { status: 204 });
      }
      return Response.json(rows);
    }
    if (url.startsWith('https://db.test/rest/v1/lab_profiles')) {
      const uid = decodeURIComponent(/user_id=eq\.([^&]+)/.exec(url)?.[1] ?? '');
      const data = db.labProfiles?.[uid];
      return Response.json(data ? [{ data }] : []);
    }
    throw new Error(`unexpected fetch ${url}`);
  });
}

const freshDb = (): FakeDb => ({
  users: {
    'kid-token': { id: 'kid-1', email: 'kid@test.com', name: 'Noa' },
    'owner-token': { id: 'owner-1', email: 'OWNER@test.com', name: 'Owner' },
  },
  profiles: {
    'kid-1': { approved: false, notified_at: null, email: 'kid@test.com', name: 'Noa', credits: 10, welcome_given: true },
    'owner-1': { approved: false, notified_at: null, email: 'owner@test.com', name: 'Owner' },
  },
  telegram: [],
  google: [],
  activity: [],
  photos: [],
  config: null,
});

const req = (path: string, init: RequestInit & { token?: string } = {}) =>
  new Request(`https://lab.test${path}`, {
    ...init,
    headers: { ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}), 'Content-Type': 'application/json' },
  });

const textBody = JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'hi' }] }], tools: ['nope'] });

let db: FakeDb;
let deps: LabDeps;

beforeEach(() => {
  resetLabState();
  db = freshDb();
  deps = { fetch: fakeServices(db), now: () => 1_000_000 };
});

describe('isImageRequest', () => {
  it('the configured image model is always a picture, even with no "image" in its name or no IMAGE modality', () => {
    expect(isImageRequest('gemini-nano-banana-3', {}, 'gemini-nano-banana-3')).toBe(true);
    expect(isImageRequest('gemini-nano-banana-9', {})).toBe(true);
    expect(isImageRequest('text-model', { generationConfig: { responseModalities: ['IMAGE'] } })).toBe(true);
    expect(isImageRequest('text-model', {}, 'gemini-nano-banana-3')).toBe(false);
  });
});

describe('lab server – accounts and approval', () => {
  it('a new user gets in right away, and the owner gets ONE Telegram notice (no buttons)', async () => {
    const first = await handleLab(req('/api/lab?action=request-access', { method: 'POST', token: 'kid-token' }), ENV, deps);
    expect(await first.json()).toEqual({ approved: true });
    expect(db.profiles['kid-1'].approved).toBe(true);
    expect(db.telegram).toHaveLength(1);
    expect(db.telegram[0].text).toContain('Noa');
    expect(db.telegram[0].text).toContain('kid@test.com');
    expect(db.telegram[0].urls).toEqual([]);

    await handleLab(req('/api/lab?action=request-access', { method: 'POST', token: 'kid-token' }), ENV, deps);
    expect(db.telegram).toHaveLength(1); // not again
  });

  it('📣 a new user who came from a link: the source is logged once and shown in the notice', async () => {
    const body = JSON.stringify({ source: 'share-book' });
    await handleLab(req('/api/lab?action=request-access', { method: 'POST', token: 'kid-token', body }), ENV, deps);
    expect(db.telegram[0].text).toContain('📣 הגיע/ה מ: 📤 שיתוף ספר');
    expect(db.activity.filter((a) => a.kind === 'source')).toEqual([expect.objectContaining({ user_id: 'kid-1', detail: 'share-book' })]);

    await handleLab(req('/api/lab?action=request-access', { method: 'POST', token: 'kid-token', body }), ENV, deps);
    expect(db.activity.filter((a) => a.kind === 'source')).toHaveLength(1); // not again
  });

  it('📣 a bad source is ignored', async () => {
    await handleLab(req('/api/lab?action=request-access', { method: 'POST', token: 'kid-token', body: '{"source":"<b>hi</b>"}' }), ENV, deps);
    expect(db.telegram[0].text).not.toContain('📣');
    expect(db.activity.some((a) => a.kind === 'source')).toBe(false);
    expect(cleanSource(' FB-Moms ')).toBe('fb-moms');
  });

  it('📣 new users per source: each user once, most first', () => {
    const rows = [
      { user_id: 'a', detail: 'share-book' },
      { user_id: 'b', detail: 'fb' },
      { user_id: 'c', detail: 'share-book' },
      { user_id: 'a', detail: 'fb' },
    ];
    expect(sourceCounts(rows)).toEqual([
      { source: 'share-book', users: 2 },
      { source: 'fb', users: 1 },
    ]);
  });

  it('a user blocked on the admin page is not let in again automatically', async () => {
    db.profiles['kid-1'] = { ...db.profiles['kid-1'], approved: false, blocked: true, notified_at: '2026-01-01T00:00:00Z' };
    const again = await handleLab(req('/api/lab?action=request-access', { method: 'POST', token: 'kid-token' }), ENV, deps);
    expect(await again.json()).toEqual({ approved: false });
    expect(db.profiles['kid-1'].approved).toBe(false);
    expect(db.telegram).toHaveLength(0);
  });

  it('the approve button approves; a forged link does not', async () => {
    const forged = await handleLab(req('/api/lab?action=approve&user=kid-1&sig=deadbeef'), ENV, deps);
    expect(forged.status).toBe(403);
    expect(db.profiles['kid-1'].approved).toBe(false);

    const ok = await handleLab(req(`/api/lab?action=approve&user=kid-1&sig=${approveSignature('kid-1', 'approve-secret')}`), ENV, deps);
    expect(ok.status).toBe(200);
    expect(await ok.text()).toContain('Noa');
    expect(db.profiles['kid-1'].approved).toBe(true);
  });

  it('the owner (ADMIN_EMAIL) is approved automatically, without a message', async () => {
    const res = await handleLab(req('/api/lab?action=request-access', { method: 'POST', token: 'owner-token' }), ENV, deps);
    expect(await res.json()).toEqual({ approved: true });
    expect(db.profiles['owner-1'].approved).toBe(true);
    expect(db.telegram).toHaveLength(0);
  });

  it('status tells who is signed in and approved – and never leaks secrets', async () => {
    const anon = await handleLab(req('/api/lab?action=status'), ENV, deps);
    expect(await anon.json()).toEqual({ ai: true, auth: true, open: false, signedIn: false, approved: false });
    const kid = await handleLab(req('/api/lab?action=status', { token: 'kid-token' }), ENV, deps);
    const text = await kid.text();
    expect(JSON.parse(text)).toEqual({ ai: true, auth: true, open: false, signedIn: true, approved: false });
    for (const secret of ['gemini-secret', 'service-secret', 'bot-token', 'approve-secret']) expect(text).not.toContain(secret);
  });
});

describe('lab server – AI calls', () => {
  const generate = (token?: string, model = 'text-model', body = textBody) =>
    handleLab(req(`/api/lab?action=generate&model=${model}&method=generateContent`, { method: 'POST', token, body }), ENV, deps);

  it('only signed-in AND approved users can use the AI', async () => {
    expect((await generate()).status).toBe(401);
    expect((await generate('bad-token')).status).toBe(401);
    expect((await generate('kid-token')).status).toBe(403); // waiting for approval
    db.profiles['kid-1'].approved = true;
    const ok = await generate('kid-token');
    expect(ok.status).toBe(200);
    expect(db.google).toEqual(['https://generativelanguage.googleapis.com/v1beta/models/text-model:generateContent']);
  });

  it('blocks other models, bad bodies, too many requests and too many pictures', async () => {
    db.profiles['kid-1'].approved = true;
    expect((await generate('kid-token', 'gemini-ultra')).status).toBe(400);
    expect((await generate('kid-token', 'text-model', '{oops')).status).toBe(400);
    resetLabState();
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) statuses.push((await generate('kid-token')).status);
    expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);
    resetLabState();
    const pics: number[] = [];
    for (let i = 0; i < 3; i++) pics.push((await generate('kid-token', 'gemini-image-model')).status);
    expect(pics).toEqual([200, 200, 429]);
  });

  it('Google out of budget → the owner gets ONE Telegram alert an hour, and the credits come back', async () => {
    db.profiles['kid-1'].approved = true;
    db.googleReply = {
      status: 429,
      body: JSON.stringify({ error: { code: 429, status: 'RESOURCE_EXHAUSTED', message: 'Your prepayment credits are depleted (gemini-secret). Please check your plan and billing details.' } }),
    };
    const first = await generate('kid-token', 'gemini-image-model');
    expect(first.status).toBe(429);
    expect(db.profiles['kid-1'].credits).toBe(10); // refunded
    expect(db.telegram).toHaveLength(1);
    expect(db.telegram[0].text).toContain('🚨');
    expect(db.telegram[0].text).toContain('prepayment credits are depleted');
    expect(db.telegram[0].text).not.toContain('gemini-secret');

    await generate('kid-token');
    expect(db.telegram).toHaveLength(1); // not again within the hour
    deps.now = () => 1_000_000 + 61 * 60_000;
    await generate('kid-token');
    expect(db.telegram).toHaveLength(2);
  });

  it('a busy moment or a per-minute rate limit is not an alert', async () => {
    db.profiles['kid-1'].approved = true;
    db.googleReply = { status: 429, body: '{"error":{"message":"Quota exceeded for metric: requests per minute. Please retry in 20s."}}' };
    await generate('kid-token');
    db.googleReply = { status: 503, body: '{"error":{"message":"The model is overloaded."}}' };
    await generate('kid-token');
    expect(db.telegram).toHaveLength(0);
  });

  it('isGoogleAccountProblem: budget, billing and key problems – not busy moments', () => {
    expect(isGoogleAccountProblem(403, 'PERMISSION_DENIED')).toBe(true);
    expect(isGoogleAccountProblem(400, 'API key not valid. Please pass a valid API key.')).toBe(true);
    expect(isGoogleAccountProblem(400, 'FAILED_PRECONDITION: billing is not enabled')).toBe(true);
    expect(isGoogleAccountProblem(429, 'Quota exceeded for metric generate_content_requests_per_day, limit: 0')).toBe(true);
    expect(isGoogleAccountProblem(429, 'Your prepayment credits are depleted.')).toBe(true);
    expect(isGoogleAccountProblem(429, 'Quota exceeded for quota metric GenerateRequestsPerDayPerProjectPerModel')).toBe(true);
    expect(
      isGoogleAccountProblem(429, 'You exceeded your current quota, please check your plan and billing details. Quota exceeded for metric: requests per minute, limit: 10. Please retry in 20s.'),
    ).toBe(false);
    expect(isGoogleAccountProblem(400, 'Invalid JSON payload')).toBe(false);
    expect(isGoogleAccountProblem(503, 'overloaded')).toBe(false);
  });

  it('helpers: allowlist and HTML escaping', () => {
    expect([...allowedModels(ENV)].sort()).toEqual(['gemini-image-model', 'text-model']);
    expect(escapeHtml('<b>"x"</b>')).toBe('&lt;b&gt;&quot;x&quot;&lt;/b&gt;');
  });
});

describe('lab server – open mode (accounts not set up yet)', () => {
  const OPEN_ENV: LabEnv = { ...ENV, SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '', MAX_IMAGES_PER_DAY_OPEN: '1' };
  const call = (model: string, ip: string) =>
    handleLab(
      new Request(`https://lab.test/api/lab?action=generate&model=${model}&method=generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': ip },
        body: textBody,
      }),
      OPEN_ENV,
      deps,
    );

  it('lets everyone use the AI without signing in, with the tighter picture cap', async () => {
    const status = await handleLab(req('/api/lab?action=status'), OPEN_ENV, deps);
    expect(await status.json()).toMatchObject({ ai: true, auth: false, open: true });
    expect((await call('text-model', '5.5.5.5')).status).toBe(200);
    expect((await call('gemini-image-model', '5.5.5.5')).status).toBe(200);
    expect((await call('gemini-image-model', '6.6.6.6')).status).toBe(429); // MAX_IMAGES_PER_DAY_OPEN = 1
    expect((await call('gemini-ultra', '5.5.5.5')).status).toBe(400); // still only the app's models
  });

  it('closes automatically once accounts are configured', async () => {
    const res = await handleLab(
      new Request('https://lab.test/api/lab?action=generate&model=text-model&method=generateContent', { method: 'POST', body: textBody }),
      ENV,
      deps,
    );
    expect(res.status).toBe(401);
  });
});

describe('lab server – config and the owner’s admin page', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type Json = any;
  const call = (path: string, token?: string, body?: unknown) =>
    handleLab(req(path, { method: body === undefined ? 'GET' : 'POST', token, body: body === undefined ? undefined : JSON.stringify(body) }), ENV, deps);

  it('serves the config to everyone and tells only the owner that they are the admin', async () => {
    const anon: Json = await (await call('/api/lab?action=config')).json();
    expect(anon.admin).toBe(false);
    expect(anon.config.features).toEqual({ story: true, coloring: true, readAloud: true, hall: false });
    expect(anon.config.limits.imagesPerUserPerDay).toBe(2); // MAX_IMAGES_PER_DAY
    expect(((await (await call('/api/lab?action=config', 'kid-token')).json()) as Json).admin).toBe(false);
    expect(((await (await call('/api/lab?action=config', 'owner-token')).json()) as Json).admin).toBe(true); // email case does not matter
  });

  it('admin actions: signed-out 401, other users 403, the owner 200', async () => {
    db.profiles['kid-1'].approved = true;
    expect((await call('/api/lab?action=admin-overview')).status).toBe(401);
    expect((await call('/api/lab?action=admin-overview', 'kid-token')).status).toBe(403);
    expect((await call('/api/lab?action=admin-config', 'kid-token', { announcement: 'hacked' })).status).toBe(403);
    expect((await call('/api/lab?action=admin-access', 'kid-token', { user: 'owner-1', approved: false })).status).toBe(403);
    expect(db.config).toBeNull();
    const ok = await call('/api/lab?action=admin-overview', 'owner-token');
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ overview: { users: 2 }, users: [{ id: 'kid-1' }], adminId: 'owner-1' });
  });

  it('the owner saves a validated config; the AI limits follow it', async () => {
    db.profiles['kid-1'].approved = true;
    const res = await call('/api/lab?action=admin-config', 'owner-token', {
      catalog: { animals: { added: [{ id: 'custom-red-panda-ab12', labelHe: 'פנדה אדומה', labelEn: 'red panda', emoji: '🐼' }, { id: 'BAD ID', labelHe: 'x', labelEn: 'x', emoji: 'x' }], hidden: ['lion'] } },
      limits: { imagesPerUserPerDay: 1, requestsPerMinute: 99999 },
      announcement: '<b>שלום</b>',
    });
    const saved = ((await res.json()) as Json).config;
    expect(saved.catalog.animals.added.map((a: { id: string }) => a.id)).toEqual(['custom-red-panda-ab12']);
    expect(saved.catalog.animals.hidden).toEqual(['lion']);
    expect(saved.limits).toEqual({ imagesPerUserPerDay: 1, requestsPerMinute: 300 });
    expect(saved.announcement).toBe('bשלום/b');
    expect(db.activity.at(-1)).toMatchObject({ user_id: 'owner-1', kind: 'admin' });

    // Per-user picture cap now 1 (counted from the activity log); every AI call is logged.
    const pic = () => call('/api/lab?action=generate&model=gemini-image-model&method=generateContent', 'kid-token', JSON.parse(textBody));
    expect((await pic()).status).toBe(200);
    expect((await pic()).status).toBe(429);
    expect(db.activity.filter((a) => a.user_id === 'kid-1').map((a) => a.kind)).toEqual(['ai-image']);
  });

  it('the owner approves or blocks other users, never themself', async () => {
    expect((await call('/api/lab?action=admin-access', 'owner-token', { user: 'kid-1', approved: true })).status).toBe(400); // not a uuid
    db.profiles['11111111-2222-3333-4444-555555555555'] = { approved: true, notified_at: null, email: 'b@test.com', name: 'B' };
    const block = await call('/api/lab?action=admin-access', 'owner-token', { user: '11111111-2222-3333-4444-555555555555', approved: false });
    expect(block.status).toBe(200);
    expect(db.profiles['11111111-2222-3333-4444-555555555555'].approved).toBe(false);
    expect(db.activity.at(-1)).toMatchObject({ kind: 'blocked' });
  });

  it('sanitizeConfig fills defaults for anything missing or wrong', () => {
    const c = sanitizeConfig({ features: { story: 'yes', coloring: false }, catalog: { personality: { added: ['שמח 😀', 'שמח 😀', 42] } } }, ENV);
    expect(c.features).toEqual({ story: true, coloring: false, readAloud: true, hall: false });
    expect(c.catalog.personality.added).toEqual(['שמח 😀']);
    expect(c.catalog.gear).toEqual({ added: [], hidden: [] });
    expect(c.voices).toEqual({ story: 'Erinome', questions: 'Sadaltager' });
    expect(sanitizeConfig({ voices: { story: 'Puck', questions: 'NotAVoice' } }, ENV).voices).toEqual({ story: 'Puck', questions: 'Sadaltager' });
  });

  it('the voice list and defaults match the app', () => {
    expect([...TTS_VOICES]).toEqual(APP_VOICES.map((v) => v.id));
    expect(DEFAULT_VOICES).toEqual(APP_DEFAULT_VOICES);
  });

  it('🦉 battle-question recordings: only the owner keeps them; everyone gets the exact version, CDN-kept', async () => {
    const wav = `data:audio/wav;base64,${Buffer.from('RIFFfake').toString('base64')}`;
    const row = { lang: 'he', question: 'battle', version: 'Sadaltager.abc', audio: wav };
    expect((await call('/api/lab?action=admin-hall-voice', 'kid-token', row)).status).toBe(403);
    expect((await call('/api/lab?action=admin-hall-voice', 'owner-token', { ...row, question: 'nope' })).status).toBe(400);
    expect((await call('/api/lab?action=admin-hall-voice', 'owner-token', { ...row, audio: 'data:text/html;base64,AA==' })).status).toBe(400);
    expect((await call('/api/lab?action=admin-hall-voice', 'owner-token', row)).status).toBe(200);
    const kept = (await (await call('/api/lab?action=admin-hall-voices', 'owner-token')).json()) as Json;
    expect(kept.rows).toEqual([expect.objectContaining({ lang: 'he', question: 'battle', version: 'Sadaltager.abc' })]);

    const get = (v: string, q = 'battle') => call(`/api/lab?action=hall-voice&lang=he&q=${q}&v=${v}`);
    const ok = await get('Sadaltager.abc');
    expect(ok.status).toBe(200);
    expect(ok.headers.get('Content-Type')).toBe('audio/wav');
    expect(ok.headers.get('Cache-Control')).toContain('immutable');
    expect(Buffer.from(await ok.arrayBuffer()).toString()).toBe('RIFFfake');
    expect((await get('Puck.abc')).status).toBe(404); // another voice / wording → not this file
    expect((await get('Sadaltager.abc', 'fast')).status).toBe(404);
    expect((await get('../x')).status).toBe(404);
  });
});

describe('lab server – credits', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type Json = any;
  const call = (path: string, token?: string, body?: unknown) =>
    handleLab(req(path, { method: body === undefined ? 'GET' : 'POST', token, body: body === undefined ? undefined : JSON.stringify(body) }), ENV, deps);
  const picture = (token = 'kid-token') =>
    handleLab(req('/api/lab?action=generate&model=gemini-image-model&method=generateContent', { method: 'POST', token, body: textBody }), ENV, deps);
  const text = () => handleLab(req('/api/lab?action=generate&model=text-model&method=generateContent', { method: 'POST', token: 'kid-token', body: textBody }), ENV, deps);

  beforeEach(() => {
    db.profiles['kid-1'].approved = true;
  });

  it('a new user gets the welcome gift once (5 by default)', async () => {
    db.profiles['kid-1'] = { approved: true, notified_at: null, email: 'kid@test.com', name: 'Noa', credits: 0, welcome_given: false };
    const first: Json = await (await call('/api/lab?action=config', 'kid-token')).json();
    expect(first.credits).toBe(5);
    resetLabState(); // even a fresh server instance does not give it twice
    const again: Json = await (await call('/api/lab?action=config', 'kid-token')).json();
    expect(again.credits).toBe(5);
    expect(db.activity.filter((a) => a.kind === 'credits')).toHaveLength(1);
    expect(((await (await call('/api/lab?action=credits', 'kid-token')).json()) as Json).credits).toBe(5);
  });

  it('each picture costs 1 credit (told in X-Credits-Left); text is free; 0 credits = 402 and nothing is drawn', async () => {
    db.profiles['kid-1'].credits = 1;
    const one = await picture();
    expect(one.status).toBe(200);
    expect(one.headers.get('X-Credits-Left')).toBe('0');
    expect((await text()).status).toBe(200);
    expect(db.profiles['kid-1'].credits).toBe(0);
    const none = await picture();
    expect(none.status).toBe(402);
    expect(await none.json()).toMatchObject({ error: 'not enough credits', credits: 0, price: 1 });
    expect(db.google.filter((u) => /image/.test(u))).toHaveLength(1);
  });

  it('a coloring page (the coloring sentence + the hero picture) is free – but still counts as a picture', async () => {
    expect(COLORING_ANCHOR).toBe(COLORING_PAGE_ANCHOR); // the server spots the app's exact sentence
    const coloring = (withPicture: boolean) =>
      handleLab(
        req('/api/lab?action=generate&model=gemini-image-model&method=generateContent', {
          method: 'POST',
          token: 'kid-token',
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  { text: `Trace this hero as a coloring page, ${COLORING_PAGE_ANCHOR}` },
                  ...(withPicture ? [{ inlineData: { mimeType: 'image/jpeg', data: 'AAAA' } }] : []),
                ],
              },
            ],
          }),
        }),
        ENV,
        deps,
      );
    db.profiles['kid-1'].credits = 0;
    const free = await coloring(true);
    expect(free.status).toBe(200);
    expect(free.headers.get('X-Credits-Left')).toBeNull();
    expect(db.profiles['kid-1'].credits).toBe(0);
    expect(db.activity.at(-1)).toMatchObject({ kind: 'ai-image' }); // the daily picture cap sees it
    // The sentence alone (no hero picture to trace) is an ordinary, paid picture.
    expect((await coloring(false)).status).toBe(402);
  });

  it('gives the credit back when the picture fails; with the database down nothing is drawn', async () => {
    db.profiles['kid-1'].credits = 3;
    db.failGoogle = 'error';
    expect((await picture()).status).toBe(503);
    expect(db.profiles['kid-1'].credits).toBe(3);
    db.failGoogle = 'db';
    expect((await picture()).status).toBe(503);
    expect(db.google.filter((u) => /image/.test(u))).toHaveLength(1); // only the first (failed) try reached Google
    db.failGoogle = undefined;
  });

  it('the owner adds, removes or sets credits for anyone – themself too; others cannot', async () => {
    const user = '11111111-2222-3333-4444-555555555555';
    const owner = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
    db.profiles[user] = { approved: true, notified_at: null, email: 'b@test.com', name: 'B', credits: 5 };
    db.profiles[owner] = { approved: true, notified_at: null, email: 'owner@test.com', name: 'Owner', credits: 0 };
    const credits = async (body: unknown, token = 'owner-token') => (await (await call('/api/lab?action=admin-credits', token, body)).json()) as Json;
    expect((await call('/api/lab?action=admin-credits', 'kid-token', { user, mode: 'add', amount: 100 })).status).toBe(403);
    expect((await credits({ user, mode: 'add', amount: 10 })).credits).toBe(15);
    expect((await credits({ user, mode: 'add', amount: -20 })).credits).toBe(0);
    expect((await credits({ user, mode: 'set', amount: 7 })).credits).toBe(7);
    expect((await call('/api/lab?action=admin-credits', 'owner-token', { user, mode: 'set', amount: -1 })).status).toBe(400);
    expect((await credits({ user: owner, mode: 'add', amount: 50 })).credits).toBe(50);
    expect(db.activity.filter((a) => a.kind === 'credits').map((a) => a.detail)).toEqual([
      '+10 · מנהל · יתרה 15',
      '-20 · מנהל · יתרה 0',
      'נקבע ל-7 · מנהל · יתרה 7',
      '+50 · מנהל · יתרה 50',
    ]);
  });

  it('owner gifts wait as an unseen gift: added or set-up credits only, never the owner’s own', async () => {
    const user = '11111111-2222-3333-4444-555555555555';
    const owner = 'owner-1';
    db.profiles[user] = { approved: true, notified_at: null, email: 'b@test.com', name: 'B', credits: 5 };
    db.profiles[owner] = { approved: true, notified_at: null, email: 'owner@test.com', name: 'Owner', credits: 0 };
    const change = (body: unknown) => call('/api/lab?action=admin-credits', 'owner-token', body);
    await change({ user, mode: 'add', amount: 10 });
    expect(db.profiles[user].credit_gift).toBe(10);
    await change({ user, mode: 'add', amount: -3 }); // taking away is not a gift
    expect(db.profiles[user].credit_gift).toBe(10);
    await change({ user, mode: 'set', amount: 20 }); // 12 → 20 = +8
    expect(db.profiles[user].credit_gift).toBe(18);
    await change({ user, mode: 'set', amount: 2 }); // lower – nothing
    expect(db.profiles[user].credit_gift).toBe(18);
    await change({ user: owner, mode: 'add', amount: 50 });
    expect(db.profiles[owner].credit_gift ?? 0).toBe(0);
  });

  it('config and credits tell the user about an unseen gift; credit-gift-seen clears only what was shown', async () => {
    db.profiles['kid-1'] = { ...db.profiles['kid-1'], credits: 20, welcome_given: true, credit_gift: 14 };
    expect(((await (await call('/api/lab?action=config', 'kid-token')).json()) as Json).gift).toBe(14);
    expect(await (await call('/api/lab?action=credits', 'kid-token')).json()).toEqual({ credits: 20, gift: 14 });
    db.profiles['kid-1'].credit_gift = 19; // another +5 arrived while the notice was on screen
    expect(await (await call('/api/lab?action=credit-gift-seen', 'kid-token', { amount: 14 })).json()).toEqual({ gift: 5 });
    expect(((await (await call('/api/lab?action=credits', 'kid-token')).json()) as Json).gift).toBe(5);
    expect((await call('/api/lab?action=credit-gift-seen', undefined, { amount: 5 })).status).toBe(401);
    expect((await call('/api/lab?action=credit-gift-seen', 'kid-token', { amount: 0 })).status).toBe(400);
  });

  it('the welcome gift and a refunded picture are not gifts', async () => {
    db.profiles['kid-1'] = { approved: true, notified_at: null, email: 'kid@test.com', name: 'Noa', credits: 0, welcome_given: false };
    expect(((await (await call('/api/lab?action=config', 'kid-token')).json()) as Json).gift).toBe(0);
    db.failGoogle = 'error';
    await picture();
    db.failGoogle = undefined;
    expect(db.profiles['kid-1'].credits).toBe(5);
    expect(db.profiles['kid-1'].credit_gift ?? 0).toBe(0);
  });
});

describe('lab server – asking the owner for more credits', () => {
  const ask = () => handleLab(req('/api/lab?action=request-credits', { method: 'POST', token: 'kid-token' }), ENV, deps);
  const open = (url: string) => handleLab(new Request(url), ENV, deps);

  beforeEach(() => {
    db.profiles['kid-1'].approved = true;
    db.profiles['kid-1'].credits = 0;
  });

  it('sends ONE Telegram message with +5 / +10 / +20 buttons; asking again within the hour does not spam', async () => {
    expect(await (await ask()).json()).toEqual({ sent: true });
    expect(db.telegram).toHaveLength(1);
    expect(db.telegram[0].text).toContain('Noa');
    expect(db.telegram[0].urls).toHaveLength(3);
    expect(db.telegram[0].urls[1]).toContain('amount=10');
    expect(await (await ask()).json()).toEqual({ sent: false, alreadyAsked: true });
    expect(db.telegram).toHaveLength(1);
  });

  it('a button adds the credits once; a second tap or a forged link adds nothing', async () => {
    await ask();
    const plus10 = db.telegram[0].urls[1];
    const first = await open(plus10);
    expect(first.status).toBe(200);
    expect(await first.text()).toContain('10');
    expect(db.profiles['kid-1'].credits).toBe(10);
    expect(db.profiles['kid-1'].credit_gift).toBe(10); // the kid sees "🎉 קיבלתם 10 קרדיטים!" next time
    await open(plus10); // second tap
    await open(db.telegram[0].urls[2]); // another button of the same request
    expect(db.profiles['kid-1'].credits).toBe(10);
    const t = Date.now();
    const forged = await open(`https://lab.test/api/lab?action=grant-credits&user=kid-1&amount=30&t=${t}&sig=${creditSignature('kid-1', 30, t, 'wrong-secret')}`);
    expect(forged.status).toBe(403);
    const oddAmount = await open(`https://lab.test/api/lab?action=grant-credits&user=kid-1&amount=999&t=${t}&sig=${creditSignature('kid-1', 999, t, 'approve-secret')}`);
    expect(oddAmount.status).toBe(403);
    expect(db.profiles['kid-1'].credits).toBe(10);
  });

  it('an older +14 button already sent in Telegram still works (once)', async () => {
    await ask();
    const t = Number(new URL(db.telegram[0].urls[0]).searchParams.get('t'));
    const old = `https://lab.test/api/lab?action=grant-credits&user=kid-1&amount=14&t=${t}&sig=${creditSignature('kid-1', 14, t, 'approve-secret')}`;
    expect((await open(old)).status).toBe(200);
    await open(old);
    expect(db.profiles['kid-1'].credits).toBe(14);
  });

  it('two taps arriving at the same moment (Telegram opening the link twice) still add the credits only once', async () => {
    await ask();
    const plus10 = db.telegram[0].urls[1];
    const pages = await Promise.all([open(plus10), open(plus10), open(plus10)]);
    expect(db.profiles['kid-1'].credits).toBe(10);
    expect(db.profiles['kid-1'].credit_gift).toBe(10);
    expect(db.activity.filter((a) => a.kind === 'credits' && a.detail?.startsWith('+10'))).toHaveLength(1);
    const texts = await Promise.all(pages.map((p) => p.text()));
    expect(texts.filter((t) => t.includes('נוספו קרדיטים'))).toHaveLength(1);
    expect(texts.filter((t) => t.includes('כבר טופל'))).toHaveLength(2);
  });

  it('only signed-in, approved users can ask', async () => {
    expect((await handleLab(req('/api/lab?action=request-credits', { method: 'POST' }), ENV, deps)).status).toBe(401);
    db.profiles['kid-1'].approved = false;
    expect((await ask()).status).toBe(403);
    expect(db.telegram).toHaveLength(0);
  });
});

describe('lab server – Telegram notices to the owner', () => {
  const PNG = 'data:image/png;base64,iVBORw0KGgo=';
  const visit = (token: string) => handleLab(req('/api/lab?action=config', { token }), ENV, deps);
  const created = (token: string | undefined, body: unknown) =>
    handleLab(req('/api/lab?action=hero-created', { method: 'POST', token, body: JSON.stringify(body) }), ENV, deps);
  const hero = { name: 'קיקי', animals: '🦜 תוכי + 🦌 צבי', image: PNG, redraw: false };

  beforeEach(() => {
    db.profiles['kid-1'].approved = true;
  });

  it('a visit: one message with the name and email, not again within 30 minutes (even on another server)', async () => {
    await visit('kid-token');
    expect(db.telegram).toHaveLength(1);
    expect(db.telegram[0].text).toContain('Noa');
    expect(db.telegram[0].text).toContain('kid@test.com');
    await visit('kid-token');
    resetLabState(); // a fresh server instance – the activity log still knows
    await visit('kid-token');
    expect(db.telegram).toHaveLength(1);
    deps.now = () => 1_000_000 + 31 * 60_000;
    resetLabState();
    await visit('kid-token');
    expect(db.telegram).toHaveLength(2);
  });

  it('the owner’s own visits and users waiting for approval are not reported', async () => {
    db.profiles['owner-1'].approved = true;
    await visit('owner-token');
    db.profiles['kid-1'].approved = false;
    await visit('kid-token');
    expect(db.telegram).toHaveLength(0);
  });

  it('a new hero: its picture with a caption (who, name, animals); redraw says so', async () => {
    expect(await (await created('kid-token', hero)).json()).toEqual({ sent: true });
    expect(db.photos).toHaveLength(1);
    expect(db.photos[0].type).toBe('image/png');
    expect(db.photos[0].size).toBeGreaterThan(0);
    expect(db.photos[0].caption).toContain('Noa');
    expect(db.photos[0].caption).toContain('קיקי');
    expect(db.photos[0].caption).toContain('🦜 תוכי + 🦌 צבי');
    await created('kid-token', { ...hero, redraw: true });
    expect(db.photos[1].caption).toContain('מחדש');
  });

  it('no usable picture → a text message; signed-out 401, waiting 403, the owner is skipped, spam is 429', async () => {
    await created('kid-token', { ...hero, image: 'data:image/svg+xml;base64,PHN2Zz4=' });
    expect(db.photos).toHaveLength(0);
    expect(db.telegram.at(-1)?.text).toContain('קיקי');
    await created('kid-token', hero);
    await created('kid-token', hero);
    expect((await created('kid-token', hero)).status).toBe(429); // 4th in a minute
    expect((await created(undefined, hero)).status).toBe(401);
    db.profiles['owner-1'].approved = true;
    expect(await (await created('owner-token', hero)).json()).toEqual({ sent: false });
    db.profiles['kid-1'].approved = false;
    resetLabState();
    expect((await created('kid-token', hero)).status).toBe(403);
  });

  it('a new book: a page picture with the title, both heroes and the length; own limits; the owner is skipped', async () => {
    const book = (token: string | undefined, body: unknown) =>
      handleLab(req('/api/lab?action=story-created', { method: 'POST', token, body: JSON.stringify(body) }), ENV, deps);
    const story = { title: 'קיקי והענן המזמזם', hero: 'קיקי', friend: 'בובו', pages: 5, image: PNG };
    expect(await (await book('kid-token', story)).json()).toEqual({ sent: true });
    expect(db.photos).toHaveLength(1);
    expect(db.photos[0].caption).toBe('📖 Noa יצר/ה ספר חדש: קיקי והענן המזמזם\n🦸 קיקי 🤝 בובו · 📄 5 עמודים');
    // heroes and books are limited separately: 3 heroes don't block a book
    for (let i = 0; i < 3; i++) await created('kid-token', hero);
    expect((await book('kid-token', { title: 'שני', hero: 'קיקי', pages: 3 })).status).toBe(200);
    expect(db.telegram.at(-1)?.text).toBe('📖 Noa יצר/ה ספר חדש: שני\n🦸 קיקי · 📄 3 עמודים');
    await book('kid-token', story);
    expect((await book('kid-token', story)).status).toBe(429); // 4th book in a minute
    expect((await book(undefined, story)).status).toBe(401);
    db.profiles['owner-1'].approved = true;
    expect(await (await book('owner-token', story)).json()).toEqual({ sent: false });
  });
});

describe('lab server – 🚩 reports and account deletion (Google Play rules)', () => {
  const PNG = 'data:image/png;base64,iVBORw0KGgo=';
  const post = (action: string, token?: string, body: unknown = {}) =>
    handleLab(req(`/api/lab?action=${action}`, { method: 'POST', token, body: JSON.stringify(body) }), ENV, deps);

  it('a report sends the picture, what it is, the reason and who reported it', async () => {
    const res = await post('report', 'kid-token', { what: 'story', name: 'קיקי והגלידה', page: 3, reason: 'scary', image: PNG });
    expect(await res.json()).toEqual({ sent: true });
    expect(db.photos).toHaveLength(1);
    const caption = db.photos[0].caption;
    for (const part of ['🚩', 'קיקי והגלידה', 'עמוד 3', 'מפחיד', 'Noa']) expect(caption).toContain(part);
    expect(db.activity.some((a) => a.kind === 'report')).toBe(true);
  });

  it('reports: signed-out 401, no picture → text, at most 10 an hour', async () => {
    expect((await post('report', undefined, { reason: 'other' })).status).toBe(401);
    await post('report', 'kid-token', { what: 'hero', name: 'קיקי', reason: 'nonsense', image: 'data:image/svg+xml;base64,PHN2Zz4=' });
    expect(db.photos).toHaveLength(0);
    expect(db.telegram.at(-1)?.text).toContain('אחר'); // unknown reason → "other"
    for (let i = 0; i < 9; i++) await post('report', 'kid-token', { reason: 'other' });
    expect((await post('report', 'kid-token', { reason: 'other' })).status).toBe(429);
  });

  it('delete-account removes the user (and with it all their data) and signs them out on the server', async () => {
    db.profiles['kid-1'].approved = true;
    const res = await post('delete-account', 'kid-token');
    expect(await res.json()).toEqual({ deleted: true });
    expect(db.profiles['kid-1']).toBeUndefined();
    expect(db.telegram.at(-1)?.text).toContain('מחק/ה את החשבון');
    expect(db.telegram.at(-1)?.text).not.toContain('kid@test.com');
    // the old session no longer works (no cached approval / session)
    expect((await post('delete-account', 'kid-token')).status).toBe(401);
  });

  it('delete-account: signed-out 401; the owner cannot delete the owner account; a database failure is 502', async () => {
    expect((await post('delete-account')).status).toBe(401);
    expect((await post('delete-account', 'owner-token')).status).toBe(403);
    expect(db.profiles['owner-1']).toBeDefined();
    delete db.profiles['kid-1'];
    expect((await post('delete-account', 'kid-token')).status).toBe(502);
  });
});

describe('lab server – email + password accounts (Google Play reviewers)', () => {
  beforeEach(() => {
    db.users['review-token'] = { id: 'review-1', email: 'review@test.com', name: 'review@test.com', provider: 'email' };
    db.profiles['review-1'] = { approved: false, notified_at: null, email: 'review@test.com', name: 'review@test.com' };
  });
  const ask = (token: string) => handleLab(req('/api/lab?action=request-access', { method: 'POST', token }), ENV, deps);

  it('are not let in automatically: one Telegram notice, then the owner approves on the admin page', async () => {
    expect(await (await ask('review-token')).json()).toEqual({ approved: false });
    expect(db.profiles['review-1'].approved).toBe(false);
    expect(db.telegram).toHaveLength(1);
    expect(db.telegram[0].text).toContain('review@test.com');
    await ask('review-token');
    expect(db.telegram).toHaveLength(1); // not again
    db.profiles['review-1'].approved = true; // approved on the admin page
    expect(await (await ask('review-token')).json()).toEqual({ approved: true });
  });

  it('an email account with the owner’s address is NOT the owner', async () => {
    db.users['fake-owner'] = { id: 'fake-1', email: 'owner@test.com', name: 'x', provider: 'email' };
    db.profiles['fake-1'] = { approved: false, notified_at: null, email: 'owner@test.com', name: 'x' };
    expect(await (await ask('fake-owner')).json()).toEqual({ approved: false });
    const res = await handleLab(req('/api/lab?action=admin-overview', { token: 'fake-owner' }), ENV, deps);
    expect(res.status).toBe(403);
  });
});

describe('lab server – 🐞 app errors and wizard drop-off', () => {
  const post = (action: string, body: unknown, token = 'kid-token') =>
    handleLab(req(`/api/lab?action=${action}`, { method: 'POST', token, body: JSON.stringify(body) }), ENV, deps);

  it('an app error is logged and alerts the owner once an hour per error', async () => {
    const res = await post('client-error', { message: 'Cannot read x of undefined', where: 'StoryBook', stack: 'a\nb\nc\nd\ne', agent: 'Android' });
    expect(res.status).toBe(200);
    expect(db.activity.at(-1)).toMatchObject({ user_id: 'kid-1', kind: 'client-error', detail: 'StoryBook: Cannot read x of undefined' });
    expect(db.telegram).toHaveLength(1);
    expect(db.telegram[0].text).toContain('🐞');
    expect(db.telegram[0].text).toContain('Cannot read x of undefined');
    expect(db.telegram[0].text).toContain('Noa');
    expect(db.telegram[0].text).toContain('a | b | c | d');
    expect(db.telegram[0].text).not.toContain('d | e');

    await post('client-error', { message: 'Cannot read x of undefined', where: 'StoryBook' });
    expect(db.telegram).toHaveLength(1); // the same error – no second alert
    await post('client-error', { message: 'Another one', where: 'Maze' });
    expect(db.telegram).toHaveLength(2);
  });

  it('needs a message and a signed-in user, and is rate-limited', async () => {
    expect((await post('client-error', { where: 'x' })).status).toBe(400);
    expect((await post('client-error', { message: 'x' }, 'nobody')).status).toBe(401);
    for (let i = 0; i < 9; i++) await post('client-error', { message: `e${i}` });
    expect((await post('client-error', { message: 'one too many' })).status).toBe(429);
  });

  it('funnel steps: known steps only, once per 30 minutes, never the owner', async () => {
    expect((await post('funnel', { step: 'creator-3' })).status).toBe(200);
    expect(db.activity.filter((a) => a.kind === 'funnel')).toEqual([expect.objectContaining({ user_id: 'kid-1', detail: 'creator-3' })]);
    expect(await (await post('funnel', { step: 'creator-3' })).json()).toEqual({ logged: false });
    expect((await post('funnel', { step: 'drop tables' })).status).toBe(400);
    expect(await (await post('funnel', { step: 'open' }, 'owner-token')).json()).toEqual({ logged: false });
    expect(db.activity.filter((a) => a.kind === 'funnel')).toHaveLength(1);
  });

  it('funnelCounts counts different users per step, in step order', () => {
    const counts = funnelCounts([
      { user_id: 'a', detail: 'open' },
      { user_id: 'a', detail: 'open' },
      { user_id: 'b', detail: 'open' },
      { user_id: 'a', detail: 'creator-1' },
    ]);
    expect(counts[0]).toEqual({ step: 'open', users: 2 });
    expect(counts[1]).toEqual({ step: 'creator-1', users: 1 });
    expect(counts.at(-1)).toEqual({ step: 'story-made', users: 0 });
  });
});

describe('lab server – 🛒 Google Play credit purchases', () => {
  const keys = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const account = { client_email: 'lab@project.iam.gserviceaccount.com', private_key: keys.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString() };
  const PLAY_ENV: LabEnv = { ...ENV, GOOGLE_PLAY_SERVICE_ACCOUNT: JSON.stringify(account) };
  const TOKEN = 'play-token-abcdef123456';
  const buy = (body: unknown, env: LabEnv = PLAY_ENV, token = 'kid-token') =>
    handleLab(req('/api/lab?action=purchase', { method: 'POST', token, body: JSON.stringify(body) }), env, deps);

  beforeEach(() => {
    db.profiles['kid-1'].approved = true;
    db.play = { [TOKEN]: { purchaseState: 0, acknowledgementState: 0, consumptionState: 0, orderId: 'GPA.1234' } };
  });

  it('the packs are 5 / 12 / 25 / 50 credits', () => {
    expect(CREDIT_PACKS).toEqual({ credits_5: 5, credits_12: 12, credits_25: 25, credits_50: 50 });
  });

  it('the app sells exactly the packs the server knows', () => {
    expect(Object.fromEntries(APP_PACKS.map((p) => [p.id, p.credits]))).toEqual(CREDIT_PACKS);
  });

  it('the service account is read as JSON or base64, and signs a valid JWT', async () => {
    expect(playServiceAccount(PLAY_ENV)?.client_email).toBe(account.client_email);
    expect(playServiceAccount({ GOOGLE_PLAY_SERVICE_ACCOUNT: Buffer.from(JSON.stringify(account)).toString('base64') })?.client_email).toBe(account.client_email);
    expect(playServiceAccount({ GOOGLE_PLAY_SERVICE_ACCOUNT: 'nonsense' })).toBeNull();

    await buy({ productId: 'credits_12', purchaseToken: TOKEN });
    const [head, claims, sig] = (db.playJwt ?? '').split('.');
    expect(JSON.parse(Buffer.from(claims, 'base64url').toString())).toMatchObject({ iss: account.client_email, scope: 'https://www.googleapis.com/auth/androidpublisher' });
    expect(createVerify('RSA-SHA256').update(`${head}.${claims}`).verify(keys.publicKey, sig, 'base64url')).toBe(true);
  });

  it('a verified purchase adds the credits once, consumes it at Google and tells the owner', async () => {
    const res = await buy({ productId: 'credits_12', purchaseToken: TOKEN });
    expect(await res.json()).toEqual({ credits: 22, added: 12 });
    expect(db.profiles['kid-1'].credits).toBe(22);
    expect(db.playCalls).toEqual([`GET ${TOKEN}`, `POST ${TOKEN}:acknowledge`, `POST ${TOKEN}:consume`]);
    expect(db.activity.at(-1)).toMatchObject({ kind: 'purchase' });
    expect(db.telegram.at(-1)?.text).toContain('🛒');
    expect(db.telegram.at(-1)?.text).toContain('12 קרדיטים');
    expect(db.telegram.at(-1)?.text).toContain('💰💰💰 <b>קנייה חדשה!</b>');
    expect(db.telegram.at(-1)?.chat).toBe('123');
    expect(db.telegram.at(-1)?.text).not.toContain('💳'); // no price sent → no price line

    // The same purchase again (the app retries): nothing more is added.
    const again = await buy({ productId: 'credits_12', purchaseToken: TOKEN });
    expect(await again.json()).toEqual({ credits: 22, added: 0, already: true });
    expect(db.profiles['kid-1'].credits).toBe(22);
    expect(db.purchases).toHaveLength(1);
  });

  it('the notice says what was paid (the price the app saw at Google)', async () => {
    await buy({ productId: 'credits_12', purchaseToken: TOKEN, price: { currency: 'ILS', value: '9.90' } });
    const text = db.telegram.at(-1)?.text ?? '';
    expect(text).toContain(`💳 שילם/ה: <b>${new Intl.NumberFormat('he-IL', { style: 'currency', currency: 'ILS' }).format(9.9)}</b>`);
    expect(text).not.toContain('נטו');
  });

  it('a price line: the amount paid, a test purchase is marked, nonsense is left out', () => {
    const ils = (n: number) => new Intl.NumberFormat('he-IL', { style: 'currency', currency: 'ILS' }).format(n);
    expect(paidLine({ currency: 'ILS', value: '29.90' }, false)).toBe(`💳 שילם/ה: <b>${ils(29.9)}</b>`);
    expect(paidLine({ currency: 'usd', value: '2.99' }, false)).toBe(`💳 שילם/ה: <b>${new Intl.NumberFormat('he-IL', { style: 'currency', currency: 'USD' }).format(2.99)}</b>`);
    expect(paidLine({ currency: 'ILS', value: '4.90' }, true)).toBe(`💳 מחיר: ${ils(4.9)} (בדיקה – לא חויב)`);
    for (const bad of [null, 'x', { currency: 'ILS', value: 'abc' }, { currency: '<b>', value: '1' }, { currency: 'ILS', value: '-1' }, { currency: 'ILS', value: '99999' }]) {
      expect(paidLine(bad, false)).toBeNull();
    }
  });

  it('a sale goes to its own Telegram chat (own sound) when TELEGRAM_SALES_CHAT_ID is set', async () => {
    await buy({ productId: 'credits_5', purchaseToken: TOKEN }, { ...PLAY_ENV, TELEGRAM_SALES_CHAT_ID: '-100777' });
    expect(db.telegram.at(-1)).toMatchObject({ chat: '-100777' });
    expect(db.telegram.at(-1)?.text).toContain('+5 קרדיטים');
  });

  it('Telegram being down never breaks a purchase – it is tried twice and the credits still arrive', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    db.telegramDown = 'throw';
    const res = await buy({ productId: 'credits_5', purchaseToken: TOKEN });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ credits: 15, added: 5 });
    expect(db.telegramTries).toBe(2);
    expect(quiet).toHaveBeenCalledWith(expect.stringContaining('telegram sendMessage failed: fetch failed'));

    db.telegramDown = 400; // a refusal is not retried
    db.telegramTries = 0;
    db.play!['play-token-second-0001'] = { purchaseState: 0, acknowledgementState: 0, consumptionState: 0 };
    expect((await buy({ productId: 'credits_5', purchaseToken: 'play-token-second-0001' })).status).toBe(200);
    expect(db.telegramTries).toBe(1);
    db.telegramDown = undefined;
    quiet.mockRestore();
  });

  it('a test purchase is marked as a test', async () => {
    db.play![TOKEN].purchaseType = 0;
    await buy({ productId: 'credits_5', purchaseToken: TOKEN });
    expect(db.purchases?.[0].is_test).toBe(true);
    expect(db.telegram.at(-1)?.text).toContain('🧪');
  });

  it('refuses unknown products, fake tokens, pending / canceled purchases and signed-out users', async () => {
    expect((await buy({ productId: 'credits_9999', purchaseToken: TOKEN })).status).toBe(400);
    expect((await buy({ productId: 'credits_5', purchaseToken: 'made-up-token-000' })).status).toBe(400);
    db.play![TOKEN].purchaseState = 2;
    expect(await (await buy({ productId: 'credits_5', purchaseToken: TOKEN })).json()).toEqual({ error: 'pending' });
    db.play![TOKEN].purchaseState = 1;
    expect((await buy({ productId: 'credits_5', purchaseToken: TOKEN })).status).toBe(409);
    expect((await buy({ productId: 'credits_5', purchaseToken: TOKEN }, PLAY_ENV, 'nobody')).status).toBe(401);
    expect(db.profiles['kid-1'].credits).toBe(10);
  });

  it('without a service account: no buying, and config says billing is off', async () => {
    expect((await buy({ productId: 'credits_5', purchaseToken: TOKEN }, ENV)).status).toBe(503);
    const off = (await (await handleLab(req('/api/lab?action=config', { token: 'kid-token' }), ENV, deps)).json()) as { billing: boolean };
    expect(off.billing).toBe(false);
    const on = (await (await handleLab(req('/api/lab?action=config', { token: 'kid-token' }), PLAY_ENV, deps)).json()) as { billing: boolean };
    expect(on.billing).toBe(true);
  });
});

describe('lab server – kept pictures (paid once, even if the app closed while it was drawn)', () => {
  const picture = (key?: string, token = 'kid-token') =>
    handleLab(
      new Request('https://lab.test/api/lab?action=generate&model=gemini-image-model&method=generateContent', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(key ? { 'X-Picture-Key': key } : {}) },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'a hero' }] }] }),
      }),
      { ...ENV, MAX_IMAGES_PER_DAY: '20', MAX_REQUESTS_PER_MINUTE: '50' },
      deps,
    );

  beforeEach(() => {
    db.profiles['kid-1'].approved = true;
    db.kept = {};
    deps = { ...deps, sleep: async () => {} };
  });

  it('the same key again: the kept picture, free – Google is not asked again', async () => {
    const first = await picture('job-1234-0');
    expect(first.status).toBe(200);
    expect(db.profiles['kid-1'].credits).toBe(9);
    const again = await picture('job-1234-0');
    expect(again.status).toBe(200);
    expect(again.headers.get('X-Picture-Kept')).toBe('1');
    expect(await again.text()).toBe(await first.text());
    expect(db.profiles['kid-1'].credits).toBe(9); // not charged again
    expect(db.google).toHaveLength(1);
    // another key = another picture
    await picture('job-1234-1');
    expect(db.profiles['kid-1'].credits).toBe(8);
  });

  it('a picture that failed is not kept: asking again draws it (its credits came back)', async () => {
    db.failGoogle = 'error';
    expect((await picture('job-1234-0')).status).toBe(503);
    expect(db.kept).toEqual({});
    expect(db.profiles['kid-1'].credits).toBe(10);
    db.failGoogle = undefined;
    expect((await picture('job-1234-0')).status).toBe(200);
    expect(db.google).toHaveLength(2);
  });

  it('a picture still being drawn by an earlier request is waited for, not paid twice', async () => {
    db.kept!['kid-1|job-1234-0'] = { status: 'drawing', response: null, created_at: new Date(deps.now()).toISOString() };
    let polls = 0;
    deps.sleep = async () => {
      polls += 1;
      if (polls === 2) Object.assign(db.kept!['kid-1|job-1234-0'], { status: 'done', response: '{"candidates":[{"content":{"parts":[{"inlineData":{"data":"T0s="}}]}}]}' });
    };
    const res = await picture('job-1234-0');
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('T0s=');
    expect(db.google).toHaveLength(0);
    expect(db.profiles['kid-1'].credits).toBe(10);
  });

  it('no kept-pictures table yet, a bad key or no key → drawn as before', async () => {
    db.kept = undefined;
    expect((await picture('job-1234-0')).status).toBe(200);
    db.kept = {};
    expect((await picture('bad key!')).status).toBe(200);
    expect((await picture()).status).toBe(200);
    expect(db.kept).toEqual({});
    expect(db.profiles['kid-1'].credits).toBe(7);
  });

  it('out of credits: the claim is let go (nothing kept)', async () => {
    db.profiles['kid-1'].credits = 0;
    expect((await picture('job-1234-0')).status).toBe(402);
    expect(db.kept).toEqual({});
  });

  it('kept-done: the saved book\'s pictures are deleted (only that job, only this user)', async () => {
    await picture('job-1234-0');
    await picture('job-1234-1');
    await picture('job-9999-0');
    const done = await handleLab(
      new Request('https://lab.test/api/lab?action=kept-done', {
        method: 'POST',
        headers: { Authorization: 'Bearer kid-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({ job: 'job-1234' }),
      }),
      ENV,
      deps,
    );
    expect(done.status).toBe(200);
    expect(Object.keys(db.kept!)).toEqual(['kid-1|job-9999-0']);
  });
});

describe('🏛️ Hall of Heroes', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type Json = any;
  const JPEG = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
  const hero = {
    name: 'קיקי',
    animals: [
      { id: 'parrot', emoji: '🦜', nameHe: 'תוכי', nameEn: 'parrot' },
      { id: 'deer', emoji: '🦌', nameHe: 'צבי', nameEn: 'deer' },
    ],
    powers: ['עף מהר', 'חזק', 'מצחיק', 'רביעי נוסף'],
    lang: 'he',
  };
  const submit = (token: string, body: Record<string, unknown> = {}) =>
    handleLab(
      req('/api/lab?action=hall-submit', { method: 'POST', token, body: JSON.stringify({ heroId: 'hero-1', hero, nickname: 'ד״ר נמר', emoji: '🐯', image: JPEG, ...body }) }),
      ENV,
      deps,
    );
  const hallOf = (token: string) => handleLab(req('/api/lab?action=hall', { token }), ENV, deps);
  const tap = (url: string) => handleLab(new Request(url.replace(/^https?:\/\/[^/]+/, 'https://lab.test')), ENV, deps);

  beforeEach(() => {
    db.hall = [];
    db.profiles['kid-1'].approved = true;
    db.profiles['owner-1'].approved = true;
    db.users['kid2-token'] = { id: 'kid-2', email: 'kid2@test.com', name: 'Dan' };
    db.profiles['kid-2'] = { approved: true, notified_at: null, email: 'kid2@test.com', name: 'Dan', credits: 5 };
  });

  it('the week starts on Friday at 12:00 Israel time (winter and summer)', () => {
    expect(hallWeek(Date.parse('2026-12-18T09:59:00Z'))).toBe('2026-12-11'); // Friday 11:59 in Israel (UTC+2)
    expect(hallWeek(Date.parse('2026-12-18T10:00:00Z'))).toBe('2026-12-18'); // Friday 12:00
    expect(hallWeek(Date.parse('2026-12-24T21:00:00Z'))).toBe('2026-12-18'); // Thursday night
    expect(hallWeek(Date.parse('2026-07-03T08:59:00Z'))).toBe('2026-06-26'); // summer (UTC+3): Friday 11:59
    expect(hallWeek(Date.parse('2026-07-03T09:00:00Z'))).toBe('2026-07-03');
  });

  it('cleanHallHero: two animals and a name are a must; at most 3 powers; odd ids become "custom"', () => {
    const clean = cleanHallHero({ ...hero, animals: [{ ...hero.animals[0], id: 'Bad Id!' }, hero.animals[1]] });
    expect(clean?.powers).toEqual(['עף מהר', 'חזק', 'מצחיק']);
    expect(clean?.animals[0].id).toBe('custom');
    expect(cleanHallHero({ ...hero, name: '' })).toBeNull();
    expect(cleanHallHero({ ...hero, animals: [hero.animals[0]] })).toBeNull();
  });

  it('a child’s hero waits for the owner: a Telegram photo with ✅ / ❌; nobody sees it before approval', async () => {
    const res = await submit('kid-token');
    expect(await res.json()).toMatchObject({ status: 'pending' });
    expect(db.hall).toHaveLength(1);
    expect(db.hall![0]).toMatchObject({ status: 'pending', nickname: 'ד״ר נמר', emoji: '🐯', hero_id: 'hero-1', picture: JPEG });
    expect(db.photos).toHaveLength(1);
    expect(db.photos[0].caption).toContain('קיקי');
    expect(db.photos[0].caption).toContain('kid@test.com');
    expect(db.photos[0].buttons?.map((b) => b.text)).toEqual(['✅ לאשר', '❌ לדחות']);

    const other = await ((await hallOf('kid2-token')).json() as Promise<Json>);
    expect(other.entries).toEqual([]);
    const mine = await ((await hallOf('kid-token')).json() as Promise<Json>);
    expect(mine.mine).toMatchObject({ heroId: 'hero-1', status: 'pending', picture: null });
  });

  it('✅ approve: shown to everyone (nickname + emoji, never the user id); a second tap changes nothing', async () => {
    await submit('kid-token');
    const approve = db.photos[0].buttons![0].url;
    expect((await tap(approve)).status).toBe(200);
    expect(db.hall![0].status).toBe('approved');
    const second = await tap(approve);
    expect(await second.text()).toContain('כבר טופל');

    const seen = await ((await hallOf('kid2-token')).json() as Promise<Json>);
    expect(seen.entries).toHaveLength(1);
    expect(seen.entries[0]).toMatchObject({ nickname: 'ד״ר נמר', emoji: '🐯', mine: false, hero: { name: 'קיקי' } });
    expect(JSON.stringify(seen)).not.toContain('kid-1');
    expect(seen.entries[0].picture).toMatch(/^\/api\/lab\?action=hall-picture&id=[0-9a-f-]+&v=\d+$/);
    const own = await ((await hallOf('kid-token')).json() as Promise<Json>);
    expect(own.entries[0].mine).toBe(true);

    // The picture is served (public, cached)
    const picture = await handleLab(req(seen.entries[0].picture), ENV, deps);
    expect(picture.status).toBe(200);
    expect(picture.headers.get('Content-Type')).toBe('image/jpeg');
    expect(picture.headers.get('Cache-Control')).toContain('public');
  });

  it('❌ reject: stays hidden, and another hero may be sent', async () => {
    await submit('kid-token');
    await tap(db.photos[0].buttons![1].url);
    expect(db.hall![0].status).toBe('rejected');
    const picture = await handleLab(req(`/api/lab?action=hall-picture&id=${db.hall![0].id}&v=1`), ENV, deps);
    expect(picture.status).toBe(404);
    expect(await (await submit('kid-token', { heroId: 'hero-2' })).json()).toMatchObject({ status: 'pending' });
    expect(db.hall).toHaveLength(1);
    expect(db.hall![0]).toMatchObject({ hero_id: 'hero-2', status: 'pending' });
  });

  it('a new hero replaces the old one: the old message’s buttons no longer work', async () => {
    await submit('kid-token');
    const oldApprove = db.photos[0].buttons![0].url;
    deps.now = () => 1_000_000 + 60_000;
    await submit('kid-token', { heroId: 'hero-2' });
    expect(await (await tap(oldApprove)).text()).toContain('הוחלף');
    expect(db.hall![0].status).toBe('pending');
    await tap(db.photos[1].buttons![0].url);
    expect(db.hall![0]).toMatchObject({ hero_id: 'hero-2', status: 'approved' });
  });

  it('a forged or changed button is refused', async () => {
    await submit('kid-token');
    const approve = db.photos[0].buttons![0].url;
    expect((await tap(approve.replace('d=approve', 'd=remove'))).status).toBe(403);
    const t = Date.parse(String(db.hall![0].submitted_at));
    expect(hallSignature(String(db.hall![0].id), t, 'approve', 'wrong-secret')).not.toBe(new URL(approve).searchParams.get('sig'));
    expect(db.hall![0].status).toBe('pending');
  });

  it('the owner’s own hero is shown at once (no Telegram)', async () => {
    expect(await (await submit('owner-token')).json()).toMatchObject({ status: 'approved' });
    expect(db.photos).toHaveLength(0);
  });

  it('a nickname and a real picture are a must; signed-out / waiting users can’t send or look', async () => {
    expect((await submit('kid-token', { nickname: '  ' })).status).toBe(409);
    expect((await submit('kid-token', { image: 'data:image/svg+xml;base64,PHN2Zz4=' })).status).toBe(400);
    expect((await handleLab(req('/api/lab?action=hall'), ENV, deps)).status).toBe(401);
    db.profiles['kid-1'].approved = false;
    resetLabState();
    expect((await submit('kid-token')).status).toBe(403);
    expect((await hallOf('kid-token')).status).toBe(403);
    expect(db.hall).toHaveLength(0);
  });

  it('🚩 a report on a hall hero: its picture from the hall + "🗑️ take it out"; then it can’t come back this week', async () => {
    await submit('kid-token');
    await tap(db.photos[0].buttons![0].url);
    const id = String(db.hall![0].id);
    await handleLab(
      req('/api/lab?action=report', { method: 'POST', token: 'kid2-token', body: JSON.stringify({ what: 'hall', name: 'קיקי', entry: id, reason: 'scary' }) }),
      ENV,
      deps,
    );
    const report = db.photos.at(-1)!;
    expect(report.caption).toContain('היכל');
    expect(report.caption).toContain('ד״ר נמר');
    expect(report.buttons?.[0].text).toBe('🗑️ להוציא מההיכל');
    await tap(report.buttons![0].url);
    expect(db.hall![0].status).toBe('removed');
    expect((await ((await hallOf('kid2-token')).json() as Promise<Json>)).entries).toEqual([]);
    expect((await submit('kid-token', { heroId: 'hero-3' })).status).toBe(403);
  });

  it('blocking a user on the admin page takes their hero out of the hall', async () => {
    const uid = '33333333-3333-4333-8333-333333333333';
    db.users['kid3-token'] = { id: uid, email: 'kid3@test.com', name: 'Gal' };
    db.profiles[uid] = { approved: true, notified_at: null, email: 'kid3@test.com', name: 'Gal', credits: 5 };
    await submit('kid3-token');
    await tap(db.photos[0].buttons![0].url);
    expect(db.hall![0].status).toBe('approved');
    await handleLab(req('/api/lab?action=admin-access', { method: 'POST', token: 'owner-token', body: JSON.stringify({ user: uid, approved: false }) }), ENV, deps);
    expect(db.hall![0].status).toBe('removed');
    expect((await ((await hallOf('kid-token')).json() as Promise<Json>)).entries).toEqual([]);
  });

  it('the hall is closed by default on the admin page (only the owner sees it) and the switch is kept', () => {
    expect(sanitizeConfig({}, ENV).features.hall).toBe(false);
    expect(sanitizeConfig({ features: { hall: true } }, ENV).features.hall).toBe(true);
  });

  it('no hall table yet → a calm "not ready", never a crash', async () => {
    db.hall = undefined;
    expect((await hallOf('kid-token')).status).toBe(503);
    expect((await submit('kid-token')).status).toBe(503);
  });
  describe('⚔️ duels', () => {
    const entry = (n: number, user: string, extra: Record<string, unknown> = {}) => ({
      id: `e000000${n}-0000-4000-8000-000000000000`,
      week: hallWeek(deps.now()),
      user_id: user,
      hero_id: `hero-${n}`,
      status: 'approved',
      hero: { ...hero, name: `גיבור ${n}` },
      nickname: `כינוי ${n}`,
      emoji: '🦁',
      picture: JPEG,
      submitted_at: new Date(deps.now() - 60_000).toISOString(),
      duels: 0,
      wins: 0,
      ...extra,
    });
    const draw = async (token: string) => (await handleLab(req('/api/lab?action=hall-duel', { method: 'POST', token }), ENV, deps)).json() as Promise<Json>;
    const vote = (token: string, duel: string, pick: string) =>
      handleLab(req('/api/lab?action=hall-vote', { method: 'POST', token, body: JSON.stringify({ duel, pick }) }), ENV, deps);

    beforeEach(() => {
      db.duels = [];
      db.hall = [entry(1, 'kid-1'), entry(2, 'kid-2'), entry(3, 'owner-1'), entry(4, 'kid-4', { status: 'pending' })];
    });

    it('pickDuel: the hero with the fewest duels first, a pair not seen today, never the last question', () => {
      const list = [
        { id: 'a', duels: 9 },
        { id: 'b', duels: 0 },
        { id: 'c', duels: 9 },
      ];
      for (let i = 0; i < 30; i++) {
        const d = pickDuel(list, new Set(['a|b']), 'battle')!;
        expect([d.a.id, d.b.id].sort()).toEqual(['b', 'c']);
        expect(d.question).not.toBe('battle');
        expect(HALL_QUESTIONS).toContain(d.question);
      }
      // Every pair seen already → still a duel (any opponent).
      expect(pickDuel(list, new Set(['a|b', 'b|c', 'a|c']), undefined)).not.toBeNull();
      expect(pickDuel([{ id: 'a' }], new Set(), undefined)).toBeNull();
    });

    it('the battle questions are the same ids in the app and on the server (17: the owner removed three)', () => {
      expect(APP_QUESTIONS.map((q) => q.id)).toEqual([...HALL_QUESTIONS]);
      expect(HALL_QUESTIONS).toHaveLength(17);
    });

    it('israelDay follows the Israel calendar', () => {
      expect(israelDay(Date.parse('2026-12-15T21:59:00Z'))).toBe('2026-12-15');
      expect(israelDay(Date.parse('2026-12-15T22:00:00Z'))).toBe('2026-12-16'); // midnight in Israel (UTC+2)
    });

    it('a duel: two approved heroes, never my own, no user ids; a pick counts once', async () => {
      const got = await draw('kid-token');
      expect(got.left).toBe(20);
      const ids = [got.duel.a.id, got.duel.b.id].sort();
      expect(ids).toEqual([db.hall![1].id, db.hall![2].id]); // not kid-1's own, not the pending one
      expect(JSON.stringify(got)).not.toContain('kid-2');
      expect(got.duel.a).toMatchObject({ mine: false, picture: expect.stringContaining('hall-picture') });

      const res = await vote('kid-token', got.duel.id, got.duel.a.id);
      expect(res.status).toBe(200);
      expect(await (res.json() as Promise<Json>)).toEqual({ counted: true, left: 19, share: null });
      const winner = db.hall!.find((e) => e.id === got.duel.a.id)!;
      const loser = db.hall!.find((e) => e.id === got.duel.b.id)!;
      expect(winner).toMatchObject({ duels: 1, wins: 1 });
      expect(loser).toMatchObject({ duels: 1, wins: 0 });
      expect((await vote('kid-token', got.duel.id, got.duel.b.id)).status).toBe(409);
      expect(loser).toMatchObject({ duels: 1, wins: 0 });
    });

    it('only a duel drawn for me, only one of its two heroes, only for a while', async () => {
      const got = await draw('kid-token');
      expect((await vote('kid2-token', got.duel.id, got.duel.a.id)).status).toBe(400);
      expect((await vote('kid-token', got.duel.id, db.hall![0].id!)).status).toBe(400);
      const later = deps.now() + 31 * 60_000;
      const at = deps.now;
      deps.now = () => later;
      expect((await vote('kid-token', got.duel.id, got.duel.a.id)).status).toBe(400);
      deps.now = at;
      expect(db.hall!.every((e) => !e.duels)).toBe(true);
    });

    it('20 picks a day count – then no more duels until tomorrow', async () => {
      for (let i = 0; i < 20; i++) {
        const got = await draw('kid-token');
        expect((await vote('kid-token', got.duel.id, got.duel.a.id)).status).toBe(200);
      }
      const total = () => db.hall!.reduce((n, e) => n + Number(e.duels ?? 0), 0);
      expect(total()).toBe(40);
      const got = await draw('kid-token');
      expect(got).toMatchObject({ done: true, left: 0 });
      expect(got.duel).toBeUndefined();
      expect(total()).toBe(40);
    });

    it('the share of the picked hero’s duels it won shows from 3 duels on', async () => {
      db.hall![1].duels = 3;
      db.hall![1].wins = 1;
      const got = await draw('kid-token');
      const res = await (await vote('kid-token', got.duel.id, db.hall![1].id!)).json() as Json;
      expect(res.share).toBe(50); // 2 of 4
    });

    it('fewer than two other heroes → no duel ("few")', async () => {
      db.hall = [entry(1, 'kid-1'), entry(2, 'kid-2')];
      expect(await draw('kid-token')).toEqual({ few: true, left: 20 });
      expect(db.duels).toEqual([]);
    });

    it('"my hero" shows its duels and wins', async () => {
      db.hall![0].duels = 7;
      db.hall![0].wins = 4;
      const mine = (await ((await hallOf('kid-token')).json() as Promise<Json>)).mine;
      expect(mine).toMatchObject({ duels: 7, wins: 4 });
    });
  });

  describe('👑 the week\'s winner', () => {
    const lastWeek = () => previousHallWeek(deps.now());
    const entry = (n: number, user: string, duels: number, wins: number, minutes = 60) => ({
      id: `f000000${n}-0000-4000-8000-000000000000`,
      week: lastWeek(),
      user_id: user,
      hero_id: `hero-${n}`,
      status: 'approved',
      hero: { ...hero, name: `גיבור ${n}` },
      nickname: `כינוי ${n}`,
      emoji: '🦁',
      picture: JPEG,
      submitted_at: new Date(deps.now() - minutes * 60_000).toISOString(),
      duels,
      wins,
    });
    const close = () => handleLab(req('/api/lab?action=hall-close'), ENV, deps);

    beforeEach(() => {
      db.winners = [];
    });

    it('previousHallWeek = the Friday a week before the current week', () => {
      const now = Date.parse('2026-12-18T10:30:00Z'); // Friday 12:30 → this week 2026-12-18
      expect(previousHallWeek(now)).toBe('2026-12-11');
      expect(previousHallWeek(Date.parse('2026-12-18T09:30:00Z'))).toBe('2026-12-04');
    });

    it('pickWinner: the best win share among heroes with enough duels; a tie → more duels, then the earlier one', () => {
      const at = (m: number) => new Date(Date.UTC(2026, 11, 1, 0, m)).toISOString();
      expect(pickWinner([{ duels: HALL_WIN_MIN_DUELS - 1, wins: 9, submitted_at: at(0) }])).toBeNull();
      const lucky = { duels: 3, wins: 3, submitted_at: at(0) };
      const good = { duels: 20, wins: 15, submitted_at: at(1) };
      const fine = { duels: 40, wins: 28, submitted_at: at(2) };
      expect(pickWinner([lucky, fine, good])).toBe(good); // 75% beats 70%; the 3-duel 100% does not count
      const same = { duels: 40, wins: 30, submitted_at: at(3) };
      expect(pickWinner([good, same])).toBe(same); // 75% each → more duels
      const twin = { duels: 20, wins: 15, submitted_at: at(0) };
      expect(pickWinner([good, twin])).toBe(twin); // all equal → sent first
    });

    it('closing: the winner goes to the owner with ✅ / ❌ – once; nothing is given before the ✅', async () => {
      db.hall!.push(entry(1, 'kid-1', 20, 15), entry(2, 'kid-2', 20, 8), entry(3, 'owner-1', 2, 2));
      const start = db.profiles['kid-1'].credits;
      expect((await close()).status).toBe(200);
      expect(db.winners).toEqual([expect.objectContaining({ week: lastWeek(), user_id: 'kid-1', status: 'pending', duels: 20, wins: 15 })]);
      expect(db.photos).toHaveLength(1);
      expect(db.photos[0].caption).toContain('גיבור 1');
      expect(db.photos[0].caption).toContain('75%');
      expect(db.photos[0].buttons!.map((b) => b.text)).toEqual(['✅ לאשר כגיבור השבוע', '❌ לא השבוע']);
      expect(db.profiles['kid-1'].credits).toBe(start);
      // the first hall visit and the cron again: no second message
      resetLabState();
      await hallOf('kid2-token');
      await close();
      expect(db.photos).toHaveLength(1);
      expect(db.winners).toHaveLength(1);
    });

    it('two steps: ✅ gives the crown and the top of the hall, then a SECOND question gives the credits – once', async () => {
      db.hall!.push(entry(1, 'kid-1', 20, 15));
      const start = Number(db.profiles['kid-1'].credits);
      await close();
      const [ok, no] = db.photos[0].buttons!.map((b) => b.url);
      const forged = ok.replace(/sig=[0-9a-f]+/, 'sig=' + '0'.repeat(64));
      expect((await tap(forged)).status).toBe(403);
      // the credits button can't come before ✅
      const giftEarly = ok.replace('d=approve', 'd=gift').replace(/sig=[0-9a-f]+/, `sig=${hallWinSignature(lastWeek(), 'gift', ENV.APPROVE_SECRET!)}`);
      expect(await (await tap(giftEarly)).text()).toContain('קודם צריך לאשר');
      expect(db.profiles['kid-1'].credits).toBe(start);

      expect((await tap(ok)).status).toBe(200);
      expect(db.winners![0].status).toBe('approved');
      expect(db.profiles['kid-1'].credits).toBe(start); // ✅ alone gives no credits
      const ask = db.telegram.at(-1)!;
      expect(ask.text).toContain(`${HALL_WIN_CREDITS} קרדיטים במתנה`);
      const [gift, nogift] = ask.urls;
      expect(gift).toContain('d=gift');
      expect(nogift).toContain('d=nogift');
      await tap(ok);
      await tap(no); // too late – already approved
      expect(db.telegram.filter((m) => m.text?.includes('במתנה'))).toHaveLength(1);

      expect(((await (await hallOf('kid-token')).json()) as Json).champion.credits).toBe(0);
      await tap(gift);
      await tap(gift);
      await tap(nogift); // too late – already given
      expect(db.profiles['kid-1'].credits).toBe(start + HALL_WIN_CREDITS);
      expect(db.profiles['kid-1'].credit_gift).toBe(HALL_WIN_CREDITS);
      expect(db.winners![0].prize).toBe(HALL_WIN_CREDITS);

      const mine = (await (await hallOf('kid-token')).json()) as Json;
      expect(mine.champion).toMatchObject({ hero: { name: 'גיבור 1' }, nickname: 'כינוי 1', duels: 20, wins: 15, mine: true, credits: HALL_WIN_CREDITS });
      expect(mine.champion.picture).toContain('action=hall-picture');
      expect(((await (await hallOf('kid2-token')).json()) as Json).champion.mine).toBe(false);
      const cfg = (token: string) => handleLab(req('/api/lab?action=config', { token }), ENV, deps).then((r) => r.json() as Promise<Json>);
      expect((await cfg('kid-token')).crown).toBe(true);
      expect((await cfg('kid2-token')).crown).toBe(false);
    });

    it('❌ not this week: no credits, no crown, no champion', async () => {
      db.hall!.push(entry(1, 'kid-1', 20, 15));
      const start = db.profiles['kid-1'].credits;
      await close();
      await tap(db.photos[0].buttons![1].url);
      expect(db.winners![0].status).toBe('skipped');
      expect(db.telegram.some((m) => m.text?.includes('במתנה'))).toBe(false);
      expect(db.profiles['kid-1'].credits).toBe(start);
      expect(((await (await hallOf('kid-token')).json()) as Json).champion).toBeNull();
    });

    it('no hero with enough duels → a short note to the owner, no winner; an empty hall → silence', async () => {
      db.hall!.push(entry(1, 'kid-1', HALL_WIN_MIN_DUELS - 1, 9));
      await close();
      expect(db.winners![0]).toMatchObject({ status: 'none', user_id: null });
      expect(db.telegram.at(-1)!.text).toContain('אין גיבור שבוע');
      db.winners = [];
      db.hall = [];
      const before = db.telegram.length;
      resetLabState();
      await close();
      expect(db.telegram.length).toBe(before);
    });

    it('the cron needs Vercel\'s secret when one is set; no winners table → nothing breaks', async () => {
      const withSecret = { ...ENV, CRON_SECRET: 'cron-1' };
      expect((await handleLab(req('/api/lab?action=hall-close'), withSecret, deps)).status).toBe(401);
      const ok = new Request('https://lab.test/api/lab?action=hall-close', { headers: { authorization: 'Bearer cron-1' } });
      expect((await handleLab(ok, withSecret, deps)).status).toBe(200);
      db.winners = undefined;
      expect((await close()).status).toBe(200);
      expect((await hallOf('kid-token')).status).toBe(200);
    });

    it('a deleted account leaves its winner row (the week stays closed) without the hero or the nickname', async () => {
      db.hall!.push(entry(1, 'kid-1', 20, 15));
      await close();
      await tap(db.photos[0].buttons![0].url);
      const del = await handleLab(req('/api/lab?action=delete-account', { method: 'POST', token: 'kid-token' }), ENV, deps);
      expect(del.status).toBe(200);
      expect(db.winners![0]).toMatchObject({ week: lastWeek(), status: 'approved', hero: null, nickname: null, entry_id: null });
      expect(((await (await hallOf('kid2-token')).json()) as Json).champion).toBeNull();
    });
  });

  describe('🛠️ the hall on the admin page', () => {
    const admin = (action: string, body?: unknown, token = 'owner-token') =>
      handleLab(
        req(`/api/lab?action=${action}`, body === undefined ? { token } : { method: 'POST', token, body: JSON.stringify(body) }),
        ENV,
        deps,
      );
    const row = (n: number, status: string, user = `kid-${n}`) => ({
      id: `a000000${n}-0000-4000-8000-000000000000`,
      week: hallWeek(deps.now()),
      user_id: user,
      hero_id: `hero-${n}`,
      status,
      hero: { ...hero, name: `גיבור ${n}` },
      nickname: `כינוי ${n}`,
      emoji: '🦁',
      picture: JPEG,
      submitted_at: new Date(deps.now() - n * 60_000).toISOString(),
      duels: 0,
      wins: 0,
    });

    beforeEach(() => {
      db.winners = [];
    });

    it('only the owner: every entry of this week (any status) and its picture', async () => {
      db.hall!.push(row(1, 'pending'), row(2, 'approved'), row(3, 'removed'));
      expect((await admin('admin-hall', undefined, 'kid-token')).status).toBe(403);
      const data = (await (await admin('admin-hall')).json()) as Json;
      expect(data.ready).toBe(true);
      expect(data.minDuels).toBe(HALL_WIN_MIN_DUELS);
      expect(data.entries.map((e: Json) => e.status).sort()).toEqual(['approved', 'pending', 'removed']);
      const pic = await admin(`admin-hall-picture&id=${db.hall![0].id}`);
      expect(pic.status).toBe(200);
      expect(pic.headers.get('Content-Type')).toBe('image/jpeg');
      expect((await admin(`admin-hall-picture&id=${db.hall![0].id}`, undefined, 'kid-token')).status).toBe(403);
    });

    it('✅ / ❌ / 🗑️ an entry – each only from the right status', async () => {
      db.hall!.push(row(1, 'pending'), row(2, 'pending'), row(3, 'approved'));
      const [a, b, c] = db.hall!;
      expect(((await (await admin('admin-hall-entry', { entry: a.id, decision: 'approve' })).json()) as Json).changed).toBe(true);
      expect(a.status).toBe('approved');
      await admin('admin-hall-entry', { entry: b.id, decision: 'reject' });
      expect(b.status).toBe('rejected');
      await admin('admin-hall-entry', { entry: c.id, decision: 'remove' });
      expect(c.status).toBe('removed');
      // an approved hero can't be "rejected"; a removed one can't come back
      expect(((await (await admin('admin-hall-entry', { entry: a.id, decision: 'reject' })).json()) as Json).changed).toBe(false);
      expect(((await (await admin('admin-hall-entry', { entry: c.id, decision: 'approve' })).json()) as Json).changed).toBe(false);
      expect((await admin('admin-hall-entry', { entry: 'nope', decision: 'approve' })).status).toBe(400);
      expect((await admin('admin-hall-entry', { entry: a.id, decision: 'approve' }, 'kid-token')).status).toBe(403);
    });

    it('the week\'s winner can be decided from the admin page too: ✅, then "no credits" – nothing is given', async () => {
      const week = previousHallWeek(deps.now());
      db.winners!.push({ week, entry_id: null, user_id: 'kid-1', hero: { ...hero }, nickname: 'x', emoji: '🦁', duels: 12, wins: 9, status: 'pending' });
      const start = Number(db.profiles['kid-1'].credits);
      const first = (await (await admin('admin-hall-winner', { week, decision: 'approve' })).json()) as Json;
      expect(first.changed).toBe(true);
      expect(db.telegram.some((m) => m.text?.includes('במתנה'))).toBe(false); // the admin page asks by itself
      expect((await (await admin('admin-hall-winner', { week, decision: 'skip' })).json()) as Json).toMatchObject({ changed: false });
      expect(((await (await admin('admin-hall-winner', { week, decision: 'nogift' })).json()) as Json).changed).toBe(true);
      expect(((await (await admin('admin-hall-winner', { week, decision: 'gift' })).json()) as Json).changed).toBe(false);
      expect(db.winners![0].prize).toBe(0);
      expect(db.profiles['kid-1'].credits).toBe(start);
      expect(db.winners![0].status).toBe('approved');
      expect((await admin('admin-hall-winner', { week: 'bad', decision: 'approve' })).status).toBe(400);
    });

    const addLab = (n: number, token = 'owner-token') => admin('admin-hall-lab', { heroId: `lab-${n}`, hero: { ...hero, name: `מעבדה ${n}` }, image: JPEG }, token);

    it('🧪 lab heroes: only the owner, at most 4, each hero once; removed again', async () => {
      expect((await addLab(1, 'kid-token')).status).toBe(403);
      for (const n of [1, 2, 3, 4]) expect((await addLab(n)).status).toBe(200);
      expect((await addLab(5)).status).toBe(409); // full
      expect((await admin('admin-hall-lab', { heroId: 'lab-1', hero, image: JPEG })).status).toBe(409); // already there
      const labs = db.hall!.filter((r) => r.week === HALL_LAB);
      expect(labs).toHaveLength(HALL_LAB_MAX);
      expect(labs[0]).toMatchObject({ user_id: null, status: 'approved', emoji: '🦉' });
      const data = (await (await admin('admin-hall')).json()) as Json;
      expect(data.lab).toHaveLength(4);
      expect(data.entries).toHaveLength(0); // the children's list stays apart
      await admin('admin-hall-lab-remove', { entry: labs[0].id });
      expect(db.hall!.filter((r) => r.week === HALL_LAB)).toHaveLength(3);
    });

    it('🧪 lab heroes carry the owner\'s own nickname + emoji, refreshed when the admin hall tab opens', async () => {
      db.labProfiles = { 'owner-1': { name: 'ד״ר מגן', emoji: '🦁' } };
      await addLab(1);
      expect(db.hall!.find((r) => r.week === HALL_LAB)).toMatchObject({ nickname: 'ד״ר מגן', emoji: '🦁' });
      const shown = (await (await hallOf('kid2-token')).json()) as Json;
      expect(shown.entries[0]).toMatchObject({ nickname: 'ד״ר מגן', emoji: '🦁', house: true });
      // a new nickname: the admin hall tab puts it on every lab hero
      db.labProfiles['owner-1'] = { name: 'מגן', emoji: '🐯' };
      const data = (await (await admin('admin-hall')).json()) as Json;
      expect(data.lab[0]).toMatchObject({ nickname: 'מגן', emoji: '🐯' });
      expect(db.hall!.find((r) => r.week === HALL_LAB)).toMatchObject({ nickname: 'מגן', emoji: '🐯' });
    });

    it('🧪 lab heroes are in every week\'s hall and duels (by the professor), but never win; their numbers start again', async () => {
      await addLab(1);
      await addLab(2);
      db.hall!.push(row(1, 'approved'));
      // last week: a child's hero with 6 wins of 12 (the lab heroes will have a perfect record)
      const last = previousHallWeek(deps.now());
      db.hall!.push({ ...row(9, 'approved', 'kid-1'), week: last, duels: 12, wins: 6 });
      for (const r of db.hall!.filter((x) => x.week === HALL_LAB)) Object.assign(r, { duels: 30, wins: 30 });
      const shown = (await (await hallOf('kid2-token')).json()) as Json;
      expect(shown.entries).toHaveLength(3); // this week's child + the 2 lab heroes (not last week's)
      expect(shown.entries.at(-1).house).toBe(true); // after the children's heroes
      expect(shown.entries.filter((e: Json) => e.house)).toHaveLength(2);
      expect(shown.entries.every((e: Json) => !e.mine)).toBe(true);
      const duel = (await (await handleLab(req('/api/lab?action=hall-duel', { method: 'POST', token: 'kid2-token' }), ENV, deps)).json()) as Json;
      expect(duel.duel.a.id).not.toBe(duel.duel.b.id); // a child's hero + a lab hero, or two lab heroes

      // the hall visit closed last week: the child's hero won, not the perfect lab heroes
      expect(db.winners![0]).toMatchObject({ week: last, user_id: 'kid-1', status: 'pending' });
      expect(db.hall!.filter((x) => x.week === HALL_LAB).every((x) => x.duels === 0 && x.wins === 0)).toBe(true);
    });

    it('👑 a winner set by hand: shown at once (a child\'s hero → its crown, a lab hero → by the professor), taken off again', async () => {
      db.hall!.push(row(1, 'approved', 'kid-1'));
      await addLab(1);
      const lab = db.hall!.find((r) => r.week === HALL_LAB)!;
      expect((await admin('admin-hall-champion', { entry: db.hall![0].id }, 'kid-token')).status).toBe(403);
      expect((await admin('admin-hall-champion', { entry: db.hall![0].id })).status).toBe(200);
      const champ = ((await (await hallOf('kid-token')).json()) as Json).champion;
      expect(champ).toMatchObject({ hero: { name: 'גיבור 1' }, mine: true, credits: 0 });
      expect(db.winners![0]).toMatchObject({ manual: true, prize: 0, status: 'approved' });
      const cfg = (token: string) => handleLab(req('/api/lab?action=config', { token }), ENV, deps).then((r) => r.json() as Promise<Json>);
      expect((await cfg('kid-token')).crown).toBe(true);

      // a lab hero instead: replaces it, no crown for anyone
      expect((await admin('admin-hall-champion', { entry: lab.id })).status).toBe(200);
      expect(db.winners).toHaveLength(1);
      const labChamp = ((await (await hallOf('kid-token')).json()) as Json).champion;
      expect(labChamp).toMatchObject({ hero: { name: 'מעבדה 1' }, house: true, mine: false });
      expect((await cfg('kid-token')).crown).toBe(false);

      await admin('admin-hall-champion-clear', {});
      expect(((await (await hallOf('kid-token')).json()) as Json).champion).toBeNull();
      // not a hall hero → refused
      expect((await admin('admin-hall-champion', { entry: '99999999-0000-4000-8000-000000000000' })).status).toBe(404);
    });
  });
});
