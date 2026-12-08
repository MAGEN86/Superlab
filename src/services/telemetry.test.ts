import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./auth', () => ({ accountsEnabled: () => true, currentAccessToken: () => 'token', LAB_API: '/api/lab' }));
const { isNoise, reportError, resetTelemetry, trackStep } = await import('./telemetry');

const fetchMock = vi.fn(() => Promise.resolve(new Response('{}')));

beforeEach(() => {
  resetTelemetry();
  fetchMock.mockClear();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const sent = () => fetchMock.mock.calls.map((call) => {
  const [url, init] = call as unknown as [string, RequestInit];
  return { url, body: JSON.parse(String(init.body)) };
});

describe('telemetry', () => {
  it('sends each step once per visit', () => {
    trackStep('creator-1');
    trackStep('creator-1');
    trackStep('creator-2');
    expect(sent()).toEqual([
      { url: '/api/lab?action=funnel', body: { step: 'creator-1' } },
      { url: '/api/lab?action=funnel', body: { step: 'creator-2' } },
    ]);
  });

  it('reports an error once, with where it happened', () => {
    reportError(new TypeError('x is undefined'), 'StoryBook');
    reportError(new TypeError('x is undefined'), 'StoryBook');
    expect(sent()).toHaveLength(1);
    expect(sent()[0].url).toBe('/api/lab?action=client-error');
    expect(sent()[0].body).toMatchObject({ message: 'TypeError: x is undefined', where: 'StoryBook' });
  });

  it('at most 5 errors per visit', () => {
    for (let i = 0; i < 9; i++) reportError(new Error(`e${i}`));
    expect(sent()).toHaveLength(5);
  });

  it('skips browser noise', () => {
    expect(isNoise('Script error.')).toBe(true);
    expect(isNoise('ResizeObserver loop completed with undelivered notifications.')).toBe(true);
    expect(isNoise('boom', 'chrome-extension://abc/x.js')).toBe(true);
    expect(isNoise('Failed to fetch')).toBe(true);
    expect(isNoise('x is undefined')).toBe(false);
    reportError(new Error('Script error.'));
    expect(sent()).toHaveLength(0);
  });
});
