/**
 * 🛒 Credit packs sold in the Play app (Google Play in-app products, consumable). The ids are permanent – they are
 * the Product IDs in Play Console and the server's CREDIT_PACKS (api/lab.ts; a test keeps both in step).
 * Prices live in Play Console (₪4.90 / ₪9.90 / ₪17.90 / ₪29.90 when decided) – the app shows Google's price.
 */
export interface CreditPack {
  id: string;
  credits: number;
  emoji: string;
  /** The recommended pack – marked in the list ("⭐ מומלץ"). */
  best?: boolean;
}

export const CREDIT_PACKS: readonly CreditPack[] = [
  { id: 'credits_5', credits: 5, emoji: '🪙' },
  { id: 'credits_12', credits: 12, emoji: '💰' },
  { id: 'credits_25', credits: 25, emoji: '🎁', best: true },
  { id: 'credits_50', credits: 50, emoji: '💎' },
];
