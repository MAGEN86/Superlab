import { ANIMALS } from '../data/options';
import type { AnimalChoice, HeroDraft } from '../types/hero';

export const animal = (id: string): AnimalChoice => {
  const found = ANIMALS.find((a) => a.id === id);
  if (!found) throw new Error(`unknown animal ${id}`);
  return found;
};

/** "KIKI" from the Sample folder: parrot on top of a deer. */
export const kikiDraft = (overrides: Partial<HeroDraft> = {}): HeroDraft => ({
  animals: [animal('parrot'), animal('deer')],
  fusionLayout: 'top-bottom',
  artStyle: 'comic',
  name: 'קיקי',
  powers: ['תעופה', 'לייזר מהעיניים', 'שליטה באש ומים'],
  outfit: ['משקפי טייס', 'חרב קסומה', 'חגורה עם סמל'],
  colors: ['#ef4444', '#2563eb', '#facc15'],
  personality: 'קצת שובב 😜',
  ...overrides,
});
