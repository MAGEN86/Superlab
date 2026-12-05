import { useSyncExternalStore } from 'react';
import { appConfig, currentCredits, currentGiftNotice, subscribeConfig } from '../services/appConfig';
import type { AppConfig } from '../types/appConfig';

/** The owner's settings + content; re-renders when the admin page saves a change. */
export function useAppConfig(): AppConfig {
  return useSyncExternalStore(subscribeConfig, appConfig);
}

/** The signed-in user's credits (null = credits are not used here). */
export function useCredits(): number | null {
  return useSyncExternalStore(subscribeConfig, currentCredits);
}

/** Credits in the owner's-gift notice "🎉 קיבלתם N קרדיטים!" (0 = no notice). */
export function useGiftNotice(): number {
  return useSyncExternalStore(subscribeConfig, currentGiftNotice);
}
