import type { AppConfig, CatalogKind } from '../types/appConfig';
import type { LabeledOption } from './options';
import { ANIMALS, GEAR, OUTFIT, PERSONALITY_IDEAS, POWERS, WEAR } from './options';

/**
 * The owner's content changes (admin page) applied on top of the built-in lists in options.ts.
 *
 * - Added items are appended to the SAME arrays every module already imports (ANIMALS, POWERS, WEAR, GEAR,
 *   OUTFIT, PERSONALITY_IDEAS), so prompt building, mock art and hero cards know them with no extra code.
 * - Hidden items stay in those arrays (old heroes that use them still render and prompt correctly) and are
 *   only left out of the creator's pickers – use the `visible*` helpers there.
 */

type Mutable<T> = T extends readonly (infer U)[] ? U[] : never;

const BUILT_IN = {
  animals: [...ANIMALS],
  powers: [...POWERS],
  wear: [...WEAR],
  gear: [...GEAR],
  personality: [...PERSONALITY_IDEAS],
};

let hidden: Record<CatalogKind | 'personality', Set<string>> = {
  animals: new Set(),
  powers: new Set(),
  wear: new Set(),
  gear: new Set(),
  personality: new Set(),
};

function replaceContents<T>(target: readonly T[], items: T[]): void {
  const list = target as Mutable<typeof target>;
  list.splice(0, list.length, ...items);
}

const toOption = (i: { id: string; labelHe: string; labelEn: string; emoji: string }): LabeledOption => ({
  id: i.id,
  labelHe: i.labelHe,
  labelEn: i.labelEn,
  emoji: i.emoji,
});

/** Applies the catalog part of the config (safe to call again – always starts from the built-in lists). */
export function applyCatalog(config: AppConfig): void {
  const c = config.catalog;
  const builtInIds = (list: { id: string }[]) => new Set(list.map((i) => i.id));
  const extra = <T extends { id: string }>(items: T[], builtIn: { id: string }[]) => {
    const taken = builtInIds(builtIn);
    return items.filter((i) => !taken.has(i.id));
  };

  replaceContents(ANIMALS, [
    ...BUILT_IN.animals,
    ...extra(c.animals.added, BUILT_IN.animals).map((a) => ({ id: a.id, nameHe: a.labelHe, nameEn: a.labelEn, emoji: a.emoji })),
  ]);
  replaceContents(POWERS, [...BUILT_IN.powers, ...extra(c.powers.added, BUILT_IN.powers).map(toOption)]);
  replaceContents(WEAR, [...BUILT_IN.wear, ...extra(c.wear.added, BUILT_IN.wear).map(toOption)]);
  replaceContents(GEAR, [...BUILT_IN.gear, ...extra(c.gear.added, BUILT_IN.gear).map(toOption)]);
  replaceContents(OUTFIT, [...WEAR, ...GEAR]);
  replaceContents(PERSONALITY_IDEAS, [
    ...BUILT_IN.personality,
    ...c.personality.added.filter((p) => !BUILT_IN.personality.includes(p)),
  ]);

  hidden = {
    animals: new Set(c.animals.hidden),
    powers: new Set(c.powers.hidden),
    wear: new Set(c.wear.hidden),
    gear: new Set(c.gear.hidden),
    personality: new Set(c.personality.hidden),
  };
}

/** Built-in items of a list (the admin page shows them apart from the owner's additions). */
export function builtInItems(kind: CatalogKind): LabeledOption[] {
  if (kind === 'animals') return BUILT_IN.animals.map((a) => ({ id: a.id, labelHe: a.nameHe, labelEn: a.nameEn, emoji: a.emoji }));
  return BUILT_IN[kind].map(toOption);
}

export function builtInPersonality(): string[] {
  return [...BUILT_IN.personality];
}

/* ---------- what the creator shows ---------- */

export const visibleAnimals = () => ANIMALS.filter((a) => !hidden.animals.has(a.id));
export const visiblePowers = () => POWERS.filter((p) => !hidden.powers.has(p.id));
export const visibleWear = () => WEAR.filter((w) => !hidden.wear.has(w.id));
export const visibleGear = () => GEAR.filter((g) => !hidden.gear.has(g.id));
export const visiblePersonality = () => PERSONALITY_IDEAS.filter((p) => !hidden.personality.has(p));
