import { useSyncExternalStore } from 'react';
import { appConfig, subscribeConfig } from '../services/appConfig';
import type { AppConfig } from '../types/appConfig';

/** The owner's settings + content; re-renders when the admin page saves a change. */
export function useAppConfig(): AppConfig {
  return useSyncExternalStore(subscribeConfig, appConfig);
}
