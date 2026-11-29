import { beforeEach, describe, expect, it, vi } from 'vitest';
import { allowedModels, approveSignature, escapeHtml, handleLab, resetLabState, type LabEnv } from '../lab.ts';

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
  users: Record<string, { id: string; email: string; name: string }>;
  profiles: Record<string, { approved: boolean; notified_at: string | null; email: string; name: string }>;
  telegram: { text: string; url: string }[];
  google: string[];
}

/** Fake Supabase + Telegram + Google behind one fetch. */
function fakeServices(db: FakeDb) {
  return vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
    const url = String(input);
    const headers = (init?.headers ?? {}) as Record<string, string>;
    if (url === 'https://db.test/auth/v1/user') {
      const token = headers.Authorization?.replace('Bearer ', '') ?? '';
      const user = db.users[token];
      return user ? Response.json({ id: user.id, email: user.email, user_metadata: { full_name: user.name } }) : new Response('{}', { status: 401 });
    }
    if (url.startsWith('https://db.test/rest/v1/profiles')) {
      expect(headers.apikey).toBe('service-secret');
      const id = decodeURIComponent(/id=eq\.([^&]+)/.exec(url)?.[1] ?? '');
      if (init?.method === 'PATCH') {
        Object.assign(db.profiles[id], JSON.parse(init.body as string));
        return new Response(null, { status: 204 });
      }
      if (init?.method === 'POST') {
        const row = JSON.parse(init.body as string);
        db.profiles[row.id] ??= { approved: false, notified_at: null, email: row.email, name: row.name };
        return new Response(null, { status: 201 });
      }
      return Response.json(db.profiles[id] ? [db.profiles[id]] : []);
    }
    if (url.startsWith('https://api.telegram.org/botbot-token/sendMessage')) {
      const body = JSON.parse(init?.body as string);
      db.telegram.push({ text: body.text, url: body.reply_markup.inline_keyboard[0][0].url });
      return Response.json({ ok: true });
    }
    if (url.startsWith('https://generativelanguage.googleapis.com/')) {
      expect(headers['x-goog-api-key']).toBe('gemini-secret');
      db.google.push(url);
      return Response.json({ candidates: [] });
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
    'kid-1': { approved: false, notified_at: null, email: 'kid@test.com', name: 'Noa' },
    'owner-1': { approved: false, notified_at: null, email: 'owner@test.com', name: 'Owner' },
  },
  telegram: [],
  google: [],
});

const req = (path: string, init: RequestInit & { token?: string } = {}) =>
  new Request(`https://lab.test${path}`, {
    ...init,
    headers: { ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}), 'Content-Type': 'application/json' },
  });

const textBody = JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'hi' }] }], tools: ['nope'] });

let db: FakeDb;
let deps: { fetch: typeof fetch; now: () => number };

beforeEach(() => {
  resetLabState();
  db = freshDb();
  deps = { fetch: fakeServices(db), now: () => 1_000_000 };
});

describe('lab server – accounts and approval', () => {
  it('a new user is NOT approved and the owner gets ONE Telegram message with a signed approve button', async () => {
    const first = await handleLab(req('/api/lab?action=request-access', { method: 'POST', token: 'kid-token' }), ENV, deps);
    expect(await first.json()).toEqual({ approved: false });
    expect(db.telegram).toHaveLength(1);
    expect(db.telegram[0].text).toContain('Noa');
    expect(db.telegram[0].text).toContain('kid@test.com');
    expect(db.telegram[0].url).toBe(`https://lab.test/api/lab?action=approve&user=kid-1&sig=${approveSignature('kid-1', 'approve-secret')}`);

    await handleLab(req('/api/lab?action=request-access', { method: 'POST', token: 'kid-token' }), ENV, deps);
    expect(db.telegram).toHaveLength(1); // not again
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
