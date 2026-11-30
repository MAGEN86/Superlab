import { useSyncExternalStore } from 'react';
import { appConfig, currentCredits, subscribeConfig } from '../services/appConfig';
import type { AppConfig } from '../types/appConfig';

/** The owner's settings + content; re-renders when the admin page saves a change. */
export function useAppConfig(): AppConfig {
  return useSyncExternalStore(subscribeConfig, appConfig);
}

/** The signed-in user's credits (null = credits are not used here). */
export function useCredits(): number | null {
  return useSyncExternalStore(subscribeConfig, currentCredits);
}
