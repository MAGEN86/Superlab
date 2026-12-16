import { CREDIT_PACKS, type CreditPack } from '../data/creditPacks';
import { getLang } from '../i18n';
import { accountsEnabled, currentAccessToken, LAB_API } from './auth';
import { serverBilling, setBalance } from './appConfig';

/**
 * 🛒 Buying credits with Google Play Billing – only inside the Play app (a TWA with Play Billing on: the Digital Goods
 * API + Payment Request). The purchase is checked by OUR server with Google (action=purchase), which adds the credits
 * once and consumes the purchase. On the web there is no Play Billing – the "ask for credits" button stays there.
 */

const PLAY_BILLING = 'https://play.google.com/billing';

/* The Digital Goods API (Chrome in a TWA) – not in TypeScript's DOM types yet. */
interface ItemDetails {
  itemId: string;
  title: string;
  price: { currency: string; value: string };
}
interface PurchaseDetails {
  itemId: string;
  purchaseToken: string;
}
interface DigitalGoodsService {
  getDetails(itemIds: string[]): Promise<ItemDetails[]>;
  listPurchases(): Promise<PurchaseDetails[]>;
  consume(purchaseToken: string): Promise<void>;
}
type WithDigitalGoods = Window & { getDigitalGoodsService?: (provider: string) => Promise<DigitalGoodsService> };

let service: Promise<DigitalGoodsService | null> | null = null;
/** Google's price of each pack as shown to this user – sent with a purchase so the owner's notice says what was paid. */
const knownPrices = new Map<string, ItemDetails['price']>();

/** The Play Billing service, or null (a normal browser, or Play Billing is off in this app version). */
function digitalGoods(): Promise<DigitalGoodsService | null> {
  service ??= (async () => {
    const w = window as WithDigitalGoods;
    if (typeof w.getDigitalGoodsService !== 'function') return null;
    try {
      return await w.getDigitalGoodsService(PLAY_BILLING);
    } catch {
      service = null; // a failed connection is tried again next time, not kept
      return null;
    }
  })();
  return service;
}

/** How long Google may take to tell the prices before we ask again (it sometimes never answers – the window stayed on
 *  its empty loading tiles, Dec 2026). */
export const OFFERS_TIMEOUT_MS = 8000;

const timeout = <T>(promise: Promise<T>, ms: number): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(
      (v) => (clearTimeout(timer), resolve(v)),
      (e: unknown) => (clearTimeout(timer), reject(e instanceof Error ? e : new Error(String(e)))),
    );
  });

/** The last packs Google told us (memory) – the buy window shows them at once next time. */
let lastOffers: PackOffer[] = [];
export const cachedOffers = (): PackOffer[] => lastOffers;

const PLAY_APP_REFERRER = 'android-app://com.magen86.superlab';
const PLAY_APP_KEY = 'superlab-play-app';

/**
 * Running inside the Google Play app (the TWA)? Chrome opens it with an `android-app://` referrer – kept for this tab in
 * sessionStorage (a reload inside the app loses the referrer; Chrome's own tabs never get it), or Play Billing is there.
 * There "🙋 ask for credits" is never shown – the Play app is buy only (the owner's decision).
 */
export function inPlayApp(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof (window as WithDigitalGoods).getDigitalGoodsService === 'function') return true;
  try {
    if (document.referrer.startsWith(PLAY_APP_REFERRER)) sessionStorage.setItem(PLAY_APP_KEY, '1');
    return sessionStorage.getItem(PLAY_APP_KEY) === '1';
  } catch {
    return document.referrer.startsWith(PLAY_APP_REFERRER);
  }
}
inPlayApp(); // note it on start, before anything can reload the page

/** "🛒 buy credits" is offered: the Play app with billing + a signed-in user + the server can check purchases. */
export async function canBuyCredits(): Promise<boolean> {
  if (!accountsEnabled() || !currentAccessToken() || !serverBilling()) return false;
  return (await digitalGoods()) !== null;
}

export interface PackOffer extends CreditPack {
  /** Google's price in the user's currency, formatted ("‏9.90 ₪"). */
  price: string;
}

export function formatPrice(price: { currency: string; value: string }, lang = getLang()): string {
  const value = Number(price.value);
  if (!Number.isFinite(value)) return `${price.value} ${price.currency}`;
  return new Intl.NumberFormat(lang === 'he' ? 'he-IL' : 'en-US', { style: 'currency', currency: price.currency }).format(value);
}

/** The packs Google knows about, with their prices (a pack missing in Play Console is left out). */
export async function loadOffers(): Promise<PackOffer[]> {
  // Two tries, each with a time limit; a late / broken Play connection is dropped so the second try opens a new one.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const dgs = await timeout(digitalGoods(), OFFERS_TIMEOUT_MS);
      if (!dgs) return [];
      const details = await timeout(dgs.getDetails(CREDIT_PACKS.map((p) => p.id)), OFFERS_TIMEOUT_MS);
      const offers = CREDIT_PACKS.flatMap((pack) => {
        const item = details.find((d) => d.itemId === pack.id);
        if (item) knownPrices.set(pack.id, item.price);
        return item ? [{ ...pack, price: formatPrice(item.price) }] : [];
      });
      if (offers.length) lastOffers = offers;
      return offers;
    } catch (e) {
      service = null;
      if (attempt === 1) throw e;
    }
  }
  return [];
}

export type BuyResult = { ok: true; added: number; credits: number } | { ok: false; reason: 'cancelled' | 'pending' | 'failed' };

/** The pack's price at Google (for the owner's notice only – never for the credits), or undefined. */
async function priceOf(productId: string): Promise<ItemDetails['price'] | undefined> {
  if (!knownPrices.has(productId)) {
    try {
      const item = (await (await digitalGoods())?.getDetails([productId]))?.find((d) => d.itemId === productId);
      if (item) knownPrices.set(productId, item.price);
    } catch {
      // no price – the notice just leaves it out
    }
  }
  return knownPrices.get(productId);
}

/** Tells our server about a purchase. The server is safe to call twice for the same purchase. */
async function sendPurchase(productId: string, purchaseToken: string): Promise<{ status: number; credits?: number; added?: number; error?: string }> {
  const price = await priceOf(productId);
  const res = await fetch(`${LAB_API}?action=purchase`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${currentAccessToken()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ productId, purchaseToken, ...(price ? { price } : {}) }),
  });
  const data = (await res.json().catch(() => ({}))) as { credits?: number; added?: number; error?: string };
  return { status: res.status, ...data };
}

/** Google's purchase sheet for one pack → our server adds the credits. */
export async function buyPack(productId: string): Promise<BuyResult> {
  const dgs = await digitalGoods();
  if (!dgs) return { ok: false, reason: 'failed' };
  let token: string;
  try {
    const request = new PaymentRequest([{ supportedMethods: PLAY_BILLING, data: { sku: productId } }], {
      // Google shows its own price; the Payment Request API still needs a total.
      total: { label: 'Total', amount: { currency: 'ILS', value: '0' } },
    });
    const response = await request.show();
    token = (response.details as { purchaseToken?: string }).purchaseToken ?? '';
    await response.complete('success');
  } catch (err) {
    return { ok: false, reason: err instanceof DOMException && err.name === 'AbortError' ? 'cancelled' : 'failed' };
  }
  if (!token) return { ok: false, reason: 'failed' };
  try {
    const result = await sendPurchase(productId, token);
    if (result.status === 409 && result.error === 'pending') return { ok: false, reason: 'pending' };
    if (result.status !== 200 || typeof result.credits !== 'number') return { ok: false, reason: 'failed' };
    setBalance(result.credits);
    await dgs.consume(token).catch(() => undefined); // the server consumes too – this is just belt and braces
    return { ok: true, added: result.added ?? 0, credits: result.credits };
  } catch {
    // Paid, but our server was not reached: the purchase stays with Google and restorePurchases() adds it later.
    return { ok: false, reason: 'failed' };
  }
}

/**
 * At start-up: purchases Google still holds (paid, but the credits never arrived – the app closed, no internet…)
 * are sent to our server again. The server adds each purchase only once. Never throws.
 */
export async function restorePurchases(): Promise<void> {
  try {
    if (!(await canBuyCredits())) return;
    const dgs = await digitalGoods();
    for (const p of (await dgs?.listPurchases()) ?? []) {
      const result = await sendPurchase(p.itemId, p.purchaseToken);
      if (typeof result.credits === 'number') setBalance(result.credits);
      if (result.status === 200) await dgs?.consume(p.purchaseToken).catch(() => undefined);
    }
  } catch {
    // try again next start
  }
}

/** Tests only. */
export function resetBilling(): void {
  service = null;
  lastOffers = [];
  knownPrices.clear();
}
