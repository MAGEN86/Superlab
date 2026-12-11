import { useCallback, useEffect, useState } from 'react';
import { deleteHero, loadHeroes, saveHero, subscribeLocalData } from '../services/storage';
import type { Hero } from '../types/hero';

/** React state mirror of the saved heroes in storage. */
export function useHeroes() {
  const [heroes, setHeroes] = useState<Hero[]>(loadHeroes);
  // The lab opens with this device's copy; the cloud copy arrives a moment later.
  useEffect(() => subscribeLocalData(() => setHeroes(loadHeroes())), []);

  const save = useCallback((hero: Hero) => {
    const ok = saveHero({ ...hero, updatedAt: new Date().toISOString() });
    setHeroes(loadHeroes());
    return ok;
  }, []);

  const remove = useCallback((id: string) => {
    deleteHero(id);
    setHeroes(loadHeroes());
  }, []);

  /** Re-read from storage (e.g. after restoring a backup). */
  const reload = useCallback(() => setHeroes(loadHeroes()), []);

  return { heroes, save, remove, reload };
}
