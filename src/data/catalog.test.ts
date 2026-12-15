import { afterEach, describe, expect, it } from 'vitest';
import { customId } from '../components/Admin/adminFormat';
import { normalizeConfig } from '../services/appConfig';
import { DEFAULT_APP_CONFIG, type AppConfig } from '../types/appConfig';
import { applyCatalog, visibleAnimals, visibleGear, visiblePersonality } from './catalog';
import { ANIMALS, GEAR, OUTFIT, PERSONALITY_IDEAS } from './options';

const withCatalog = (catalog: Partial<AppConfig['catalog']>): AppConfig => ({
  ...DEFAULT_APP_CONFIG,
  catalog: { ...DEFAULT_APP_CONFIG.catalog, ...catalog },
});

afterEach(() => applyCatalog(DEFAULT_APP_CONFIG));

describe('catalog – the owner’s content changes', () => {
  it('adds new items to the lists every module uses (prompts, cards, mock art)', () => {
    const before = ANIMALS.length;
    applyCatalog(
      withCatalog({
        animals: { added: [{ id: 'custom-red-panda-ab12', labelHe: 'פנדה אדומה', labelEn: 'red panda', emoji: '🐼' }], hidden: [] },
        gear: { added: [{ id: 'custom-star-sword-zz99', labelHe: 'חרב כוכבים', labelEn: 'a glowing star sword', emoji: '⭐' }], hidden: [] },
        personality: { added: ['אוהב לטייל 🎒'], hidden: [] },
      }),
    );
    expect(ANIMALS).toHaveLength(before + 1);
    expect(ANIMALS.at(-1)).toEqual({ id: 'custom-red-panda-ab12', nameHe: 'פנדה אדומה', nameEn: 'red panda', emoji: '🐼' });
    expect(GEAR.some((g) => g.labelHe === 'חרב כוכבים')).toBe(true);
    expect(OUTFIT.some((g) => g.labelHe === 'חרב כוכבים')).toBe(true);
    expect(PERSONALITY_IDEAS).toContain('אוהב לטייל 🎒');
    expect(visibleGear().some((g) => g.id === 'custom-star-sword-zz99')).toBe(true);
  });

  it('hidden items leave the pickers but stay known (old heroes keep working)', () => {
    applyCatalog(withCatalog({ animals: { added: [], hidden: ['lion'] }, personality: { added: [], hidden: ['תמיד רעב 🍕'] } }));
    expect(visibleAnimals().some((a) => a.id === 'lion')).toBe(false);
    expect(ANIMALS.some((a) => a.id === 'lion')).toBe(true);
    expect(visiblePersonality()).not.toContain('תמיד רעב 🍕');
  });

  it('applying again starts from the built-in lists (no duplicates, removed items gone)', () => {
    const before = ANIMALS.length;
    const one = withCatalog({ animals: { added: [{ id: 'custom-x-0001', labelHe: 'א', labelEn: 'x', emoji: '❓' }], hidden: [] } });
    applyCatalog(one);
    applyCatalog(one);
    expect(ANIMALS).toHaveLength(before + 1);
    applyCatalog(DEFAULT_APP_CONFIG);
    expect(ANIMALS).toHaveLength(before);
    expect(visibleAnimals()).toHaveLength(before);
  });

  it('an added item may not replace a built-in one', () => {
    const before = ANIMALS.length;
    applyCatalog(withCatalog({ animals: { added: [{ id: 'lion', labelHe: 'זיוף', labelEn: 'fake', emoji: '❌' }], hidden: [] } }));
    expect(ANIMALS).toHaveLength(before);
    expect(ANIMALS.find((a) => a.id === 'lion')?.nameHe).toBe('אריה');
  });

  it('normalizeConfig fills anything missing from an older / partial config', () => {
    const c = normalizeConfig({ features: { story: false }, catalog: { animals: { added: [] } } });
    expect(c.features).toEqual({ story: false, coloring: true, readAloud: true, hall: false });
    expect(c.catalog.animals.hidden).toEqual([]);
    expect(c.catalog.personality).toEqual({ added: [], hidden: [] });
    expect(normalizeConfig(null)).toEqual(DEFAULT_APP_CONFIG);
  });

  it('customId matches the server rule', () => {
    const id = customId('Red Panda!!', () => 0.5);
    expect(id).toMatch(/^custom-red-panda-[a-z0-9]{4}$/);
    expect(id).toMatch(/^[a-z0-9-]{1,40}$/);
    expect(customId('פנדה', () => 0)).toBe('custom-item-0000');
  });
});
