import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let billingOn = true;
const setBalance = vi.fn();
vi.mock('./auth', () => ({ accountsEnabled: () => true, currentAccessToken: () => 'token', LAB_API: '/api/lab' }));
vi.mock('./appConfig', () => ({ serverBilling: () => billingOn, setBalance: (n: number) => setBalance(n) }));
const { buyPack, cachedOffers, canBuyCredits, formatPrice, inPlayApp, loadOffers, OFFERS_TIMEOUT_MS, resetBilling, restorePurchases } = await import('./billing');

const consume = vi.fn(() => Promise.resolve());
const dgs = {
  getDetails: vi.fn(async (ids: string[]) =>
    ids.filter((id) => id !== 'credits_50').map((itemId) => ({ itemId, title: itemId, price: { currency: 'ILS', value: itemId === 'credits_12' ? '9.90' : '4.90' } })),
  ),
  listPurchases: vi.fn(async () => [{ itemId: 'credits_5', purchaseToken: 'old-token-123456' }]),
  consume,
};
let server: { status: number; body: object } = { status: 200, body: { credits: 22, added: 12 } };
const fetchMock = vi.fn(async () => Response.json(server.body, { status: server.status }));
let sheet: () => Promise<unknown>;

beforeEach(() => {
  billingOn = true;
  resetBilling();
  setBalance.mockClear();
  consume.mockClear();
  fetchMock.mockClear();
  server = { status: 200, body: { credits: 22, added: 12 } };
  sheet = async () => ({ details: { purchaseToken: 'new-token-123456' }, complete: async () => undefined });
  vi.stubGlobal('getDigitalGoodsService', async () => dgs);
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal(
    'PaymentRequest',
    class {
      show() {
        return sheet();
      }
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

describe('billing (Google Play)', () => {
  it('is offered only in the Play app when the server can check purchases', async () => {
    expect(await canBuyCredits()).toBe(true);
    billingOn = false;
    expect(await canBuyCredits()).toBe(false);
    billingOn = true;
    resetBilling();
    vi.stubGlobal('getDigitalGoodsService', undefined);
    expect(await canBuyCredits()).toBe(false);
  });

  it('shows the packs Google knows, with Google’s prices', async () => {
    const offers = await loadOffers();
    expect(offers.map((o) => o.id)).toEqual(['credits_5', 'credits_12', 'credits_25']); // credits_50 not in Play yet
    expect(offers[1].price).toBe(formatPrice({ currency: 'ILS', value: '9.90' }));
  });

  it('Google does not answer the prices → asked again after a time limit (no endless empty tiles)', async () => {
    vi.useFakeTimers();
    try {
      dgs.getDetails.mockImplementationOnce(() => new Promise(() => {})); // never answers
      const offers = loadOffers();
      await vi.advanceTimersByTimeAsync(OFFERS_TIMEOUT_MS + 10);
      expect((await offers).map((o) => o.id)).toEqual(['credits_5', 'credits_12', 'credits_25']);
      expect(cachedOffers()).toHaveLength(3); // shown at once next time

      dgs.getDetails.mockImplementationOnce(() => new Promise(() => {})).mockImplementationOnce(() => new Promise(() => {}));
      const never = loadOffers().catch((e: Error) => e.message);
      await vi.advanceTimersByTimeAsync(2 * OFFERS_TIMEOUT_MS + 20);
      expect(await never).toBe('timeout'); // twice no answer → the window says so (with "try again")
    } finally {
      vi.useRealTimers();
    }
  });

  it('a purchase goes to our server, the balance updates, the purchase is consumed', async () => {
    expect(await buyPack('credits_12')).toEqual({ ok: true, added: 12, credits: 22 });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/lab?action=purchase');
    // Google's price goes along – only for the owner's notice.
    expect(JSON.parse(String(init.body))).toEqual({ productId: 'credits_12', purchaseToken: 'new-token-123456', price: { currency: 'ILS', value: '9.90' } });
    expect(setBalance).toHaveBeenCalledWith(22);
    expect(consume).toHaveBeenCalledWith('new-token-123456');
  });

  it('no price from Google → the purchase is still sent, just without a price', async () => {
    dgs.getDetails.mockRejectedValueOnce(new Error('offline'));
    await buyPack('credits_5');
    expect(JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body))).toEqual({ productId: 'credits_5', purchaseToken: 'new-token-123456' });
  });

  it('closing Google’s sheet = cancelled, nothing sent', async () => {
    sheet = async () => {
      throw new DOMException('closed', 'AbortError');
    };
    expect(await buyPack('credits_5')).toEqual({ ok: false, reason: 'cancelled' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('a pending payment and a server failure are told apart (never consumed)', async () => {
    server = { status: 409, body: { error: 'pending' } };
    expect(await buyPack('credits_5')).toEqual({ ok: false, reason: 'pending' });
    server = { status: 502, body: { error: 'x' } };
    expect(await buyPack('credits_5')).toEqual({ ok: false, reason: 'failed' });
    expect(consume).not.toHaveBeenCalled();
  });

  it('restorePurchases sends purchases Google still holds, then consumes them', async () => {
    server = { status: 200, body: { credits: 15, added: 5 } };
    await restorePurchases();
    expect(JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body))).toEqual({ productId: 'credits_5', purchaseToken: 'old-token-123456', price: { currency: 'ILS', value: '4.90' } });
    expect(setBalance).toHaveBeenCalledWith(15);
    expect(consume).toHaveBeenCalledWith('old-token-123456');
  });
});

describe('inPlayApp', () => {
  afterEach(() => sessionStorage.clear());

  it('is the Play app with Play Billing, or when Chrome opened it from the app (kept after a reload)', () => {
    expect(inPlayApp()).toBe(true); // getDigitalGoodsService is stubbed
    vi.unstubAllGlobals();
    expect(inPlayApp()).toBe(false); // a normal browser
    const referrer = vi.spyOn(document, 'referrer', 'get').mockReturnValue('android-app://com.magen86.superlab/');
    expect(inPlayApp()).toBe(true);
    referrer.mockReturnValue('https://superlab-app.com/');
    expect(inPlayApp()).toBe(true); // same tab after a reload
    referrer.mockRestore();
  });
});
