import { afterEach, describe, expect, it, vi } from 'vitest';
import { creditsMissing, currentCredits, loadAppConfig, noCreditsMessage, priceOf, refreshCredits } from './appConfig';

const serverSays = (body: unknown) => vi.fn<typeof fetch>().mockImplementation(async () => Response.json(body));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('credits on the client', () => {
  it('without accounts (no balance from the server) nothing is ever blocked', async () => {
    vi.stubGlobal('fetch', serverSays({ config: {}, admin: false, credits: null }));
    await loadAppConfig();
    expect(currentCredits()).toBeNull();
    expect(creditsMissing(10)).toBe(0);
  });

  it('knows the price of an action and how many credits are missing', async () => {
    vi.stubGlobal('fetch', serverSays({ config: { credits: { perImage: 1, signupGift: 14 } }, admin: false, credits: 3 }));
    await loadAppConfig();
    expect(currentCredits()).toBe(3);
    expect(priceOf(5)).toBe(5); // a book of 5 pages
    expect(creditsMissing(1)).toBe(0); // a hero
    expect(creditsMissing(5)).toBe(2);
    expect(noCreditsMessage(2)).toContain('2');
    expect(noCreditsMessage(1)).toContain('קרדיט אחד');
  });

  it('pictures can be made free (0 credits each)', async () => {
    vi.stubGlobal('fetch', serverSays({ config: { credits: { perImage: 0, signupGift: 14 } }, credits: 0 }));
    await loadAppConfig();
    expect(creditsMissing(10)).toBe(0);
  });

  it('refreshCredits picks up the new balance after drawing', async () => {
    vi.stubGlobal('fetch', serverSays({ config: {}, credits: 5 }));
    await loadAppConfig();
    vi.stubGlobal('fetch', serverSays({ credits: 4 }));
    await refreshCredits();
    expect(currentCredits()).toBe(4);
  });
});
