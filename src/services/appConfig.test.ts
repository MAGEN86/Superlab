import { afterEach, describe, expect, it, vi } from 'vitest';
import { closeGiftNotice, creditsMissing, currentCredits, currentGiftNotice, loadAppConfig, noCreditsMessage, priceOf, refreshCredits } from './appConfig';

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

describe('"🎉 קיבלתם N קרדיטים!" – owner gifts on the client', () => {
  /** The server: config / credits answer with `body`; credit-gift-seen calls are recorded. */
  const server = (body: unknown) => {
    const seen: unknown[] = [];
    const fn = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      if (String(input).includes('credit-gift-seen')) {
        seen.push(JSON.parse(init?.body as string));
        return Response.json({ gift: 0 });
      }
      return Response.json(body);
    });
    vi.stubGlobal('fetch', fn);
    return seen;
  };

  afterEach(() => closeGiftNotice());

  it('a gift waiting at start-up opens the notice once and tells the server it was shown', async () => {
    const seen = server({ config: {}, credits: 19, gift: 14 });
    await loadAppConfig();
    expect(currentGiftNotice()).toBe(14);
    expect(seen).toEqual([{ amount: 14 }]);
    closeGiftNotice();
    expect(currentGiftNotice()).toBe(0);
  });

  it('a gift that arrives while the lab is open shows on the next balance check; two gifts add up', async () => {
    server({ config: {}, credits: 5, gift: 0 });
    await loadAppConfig();
    expect(currentGiftNotice()).toBe(0);
    const seen = server({ credits: 10, gift: 5 });
    await refreshCredits();
    expect(currentCredits()).toBe(10);
    expect(currentGiftNotice()).toBe(5);
    server({ credits: 24, gift: 14 });
    await refreshCredits();
    expect(currentGiftNotice()).toBe(19);
    expect(seen).toEqual([{ amount: 5 }]);
  });

  it('no gift / no accounts → no notice and no call', async () => {
    const seen = server({ config: {}, credits: null, gift: 7 });
    await loadAppConfig();
    expect(currentGiftNotice()).toBe(0);
    server({ config: {}, credits: 3 }); // an older server without `gift`
    await loadAppConfig();
    expect(currentGiftNotice()).toBe(0);
    expect(seen).toEqual([]);
  });
});
