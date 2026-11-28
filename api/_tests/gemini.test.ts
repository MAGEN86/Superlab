import { beforeEach, describe, expect, it, vi } from 'vitest';
import { allowedModels, codeMatches, handleGeminiProxy, resetLimits, type ProxyEnv } from '../gemini.ts';

const ENV: ProxyEnv = {
  GEMINI_API_KEY: 'server-secret-key',
  FAMILY_CODE: 'dragon42',
  VITE_GEMINI_TEXT_MODEL: 'text-model',
  VITE_GEMINI_IMAGE_MODEL: 'gemini-image-model',
  VITE_GEMINI_TTS_MODEL: 'tts-model',
  MAX_REQUESTS_PER_MINUTE: '5',
  MAX_IMAGES_PER_DAY: '2',
};

const post = (query: string, body: unknown, code = 'dragon42', ip = '1.1.1.1') =>
  new Request(`https://site.test/api/gemini?${query}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-family-code': code, 'x-forwarded-for': ip },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

const okFetch = () => vi.fn<typeof fetch>().mockImplementation(async () => new Response('{"candidates":[]}', { status: 200 }));
const textBody = { contents: [{ role: 'user', parts: [{ text: 'hi' }] }] };

beforeEach(() => resetLimits());

describe('safe AI server', () => {
  it('reports status without calling any model, and checks the family code', async () => {
    const fetchSpy = okFetch();
    const good = await handleGeminiProxy(new Request('https://site.test/api/gemini', { headers: { 'x-family-code': 'dragon42' } }), ENV, { fetch: fetchSpy, now: Date.now });
    expect(await good.json()).toEqual({ ai: true, codeOk: true });
    const bad = await handleGeminiProxy(new Request('https://site.test/api/gemini', { headers: { 'x-family-code': 'nope' } }), ENV, { fetch: fetchSpy, now: Date.now });
    expect(await bad.json()).toEqual({ ai: true, codeOk: false });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('forwards an allowed call with the server key – and never returns the key', async () => {
    const fetchSpy = okFetch();
    const res = await handleGeminiProxy(post('model=text-model&method=generateContent', { ...textBody, tools: ['x'], secret: 1 }), ENV, { fetch: fetchSpy, now: Date.now });
    expect(res.status).toBe(200);
    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/text-model:generateContent');
    expect((init?.headers as Record<string, string>)['x-goog-api-key']).toBe('server-secret-key');
    expect(JSON.parse(init?.body as string)).toEqual(textBody); // unknown fields dropped
    expect(await res.text()).not.toContain('server-secret-key');
  });

  it('refuses: wrong code, unknown model, other methods, bad JSON, missing configuration', async () => {
    const deps = { fetch: okFetch(), now: Date.now };
    expect((await handleGeminiProxy(post('model=text-model', textBody, 'wrong'), ENV, deps)).status).toBe(401);
    expect((await handleGeminiProxy(post('model=gemini-ultra-expensive', textBody), ENV, deps)).status).toBe(400);
    expect((await handleGeminiProxy(post('model=text-model&method=predictLongRunning', textBody), ENV, deps)).status).toBe(400);
    expect((await handleGeminiProxy(post('model=text-model', '{oops'), ENV, deps)).status).toBe(400);
    expect((await handleGeminiProxy(post('model=text-model', { nothing: true }), ENV, deps)).status).toBe(400);
    expect((await handleGeminiProxy(post('model=text-model', textBody), { ...ENV, GEMINI_API_KEY: '' }, deps)).status).toBe(503);
    expect(deps.fetch).not.toHaveBeenCalled();
  });

  it('limits requests per minute per visitor and pictures per day', async () => {
    const deps = { fetch: okFetch(), now: () => 1_000_000 };
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) statuses.push((await handleGeminiProxy(post('model=text-model', textBody, 'dragon42', '9.9.9.9'), ENV, deps)).status);
    expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);

    resetLimits();
    const pics: number[] = [];
    for (let i = 0; i < 3; i++) pics.push((await handleGeminiProxy(post('model=gemini-image-model', textBody, 'dragon42', `ip${i}`), ENV, deps)).status);
    expect(pics).toEqual([200, 200, 429]);
  });

  it('compares codes safely and builds the model allowlist from the app settings', () => {
    expect(codeMatches('dragon42', 'dragon42')).toBe(true);
    expect(codeMatches('dragon4', 'dragon42')).toBe(false);
    expect(codeMatches(null, 'dragon42')).toBe(false);
    expect(codeMatches('x', undefined)).toBe(false);
    expect([...allowedModels(ENV)].sort()).toEqual(['gemini-image-model', 'text-model', 'tts-model']);
    expect([...allowedModels({ GEMINI_ALLOWED_MODELS: 'a, b' })]).toEqual(['a', 'b']);
  });
});
