import { useCallback, useEffect, useState } from 'react';
import { loadProfile, saveProfile, subscribeLocalData } from '../services/storage';
import type { KidProfile } from '../types/profile';

/** "הפרופיל שלי" as React state: re-reads when the cloud copy arrives; `save` stores a change (and syncs it). */
export function useProfile() {
  const [profile, setProfile] = useState<KidProfile>(loadProfile);
  useEffect(() => subscribeLocalData(() => setProfile(loadProfile())), []);
  const save = useCallback((next: KidProfile) => setProfile(saveProfile(next)), []);
  return { profile, save };
}
