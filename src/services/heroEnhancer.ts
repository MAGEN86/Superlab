import type { Lang } from '../i18n';
import { animalName, heroItemName, personalityText } from '../i18n/options';
import type { HeroDraft, PowerStats, StarRating } from '../types/hero';
import type { HeroTranslations } from './promptBuilder';
import { stripNiqqud } from './niqqud';
import type { LiveProvider } from './providers/types';
import { containsHebrew, softenText } from './safety';

/**
 * Prompt Enhancer: one text-model call that translates the child's Hebrew choices into short visual
 * English phrases and writes the bio (Hebrew, or English for heroes made in the English app) + stats. The CharacterBible itself is then assembled
 * deterministically by promptBuilder, so structure and style anchors never drift.
 */

export interface HeroEnhancement extends HeroTranslations {
  /** The bio, in the hero's language. */
  description?: string;
  stats?: PowerStats;
}

export const ENHANCER_INSTRUCTIONS = `You are the creative engine of a Hebrew superhero app for children aged 4-9.
You receive JSON with a child's choices in Hebrew. Return ONLY a JSON object with exactly these keys:
{
  "animalsEn": [string, string],      // English names of the two animals, in order
  "powersEn": string[],               // one short VISUAL English phrase per power, same order and length as input
  "outfitEn": string[],               // one short VISUAL English phrase per outfit/gear item, same order and length
  "personalityEn": string,            // short English personality cue for facial expression and body language
  "descriptionHe": string,            // 2-3 short, funny, warm Hebrew sentences about the hero; mention the hero's name and both animals
  "stats": { "strength": 1-5, "speed": 1-5, "wisdom": 1-5, "humor": 1-5 }  // integers that fit the hero
}
English phrases (they go to an illustrator): 3-10 words of what the eye sees – shape, color, material, glow
("a hat that makes pancakes" -> "a tall red chef hat with a tiny steaming pancake on top"). Translate what the child
wrote, also when it is silly or invented; never swap it for something else. No Hebrew in them.
The description: one playful, surprising detail that joins the child's own choices together (a power used for something
small and everyday, a personality that gets in the way of a power), not a list of the choices and not stock phrases.
Natural, correct everyday language a child understands when it is read aloud. Choose the grammatical gender that fits
the hero's name and keep it in every word; never write both forms with a slash. No emoji, no vowel points (niqqud).
Stats: make them differ – what this hero is great at gets 5, what the personality makes harder gets 1 or 2.
Rules: everything must be kid-safe and upbeat. Turn anything violent, scary or inappropriate into a playful,
cartoonish, slapstick version (weapons -> glowing magic or silly foam gadgets, no blood, no death, no horror).
Swords, clubs and magic are fine if glowing and cartoonish.`;

/** The same engine for heroes made in the English app: the choices come in English and the bio is English. */
export const ENHANCER_INSTRUCTIONS_EN = ENHANCER_INSTRUCTIONS.replace('of a Hebrew superhero app', 'of a superhero app')
  .replace("a child's choices in Hebrew", "a child's choices (in English; a few may be in Hebrew)")
  .replace('"descriptionHe": string,            // 2-3 short, funny, warm Hebrew sentences', '"descriptionEn": string,            // 2-3 short, funny, warm English sentences');

export const enhancerInstructions = (lang: Lang): string => (lang === 'en' ? ENHANCER_INSTRUCTIONS_EN : ENHANCER_INSTRUCTIONS);

const clampStar = (n: unknown, fallback: StarRating): StarRating => {
  const v = Math.round(Number(n));
  return Number.isFinite(v) ? (Math.min(5, Math.max(1, v)) as StarRating) : fallback;
};

const englishOrUndefined = (v: unknown): string | undefined =>
  typeof v === 'string' && v.trim() && !containsHebrew(v) ? softenText(v.trim()) : undefined;

function stringArray(v: unknown, length: number): string[] | undefined {
  if (!Array.isArray(v)) return undefined;
  return Array.from({ length }, (_, i) => englishOrUndefined(v[i]) ?? '');
}

/** Validates untrusted model JSON into a HeroEnhancement; invalid fields are dropped (mock fills them). */
export function parseEnhancement(raw: string, draft: HeroDraft, lang: Lang = 'he'): HeroEnhancement {
  let data: Record<string, unknown>;
  try {
    const cleaned = raw.replace(/^```(?:json)?\s*|\s*```$/g, '');
    data = JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    return {};
  }
  if (!data || typeof data !== 'object') return {};

  const animals = Array.isArray(data.animalsEn) ? data.animalsEn.map(englishOrUndefined) : [];
  const rawDescription = lang === 'en' ? data.descriptionEn : data.descriptionHe;
  const description = typeof rawDescription === 'string' ? softenText(stripNiqqud(rawDescription).trim()) : '';
  // Hebrew bio = has Hebrew; English bio = has letters and no Hebrew at all.
  const descriptionOk = lang === 'en' ? /\p{L}/u.test(description) && !containsHebrew(description) : containsHebrew(description);
  const s = (data.stats ?? {}) as Record<string, unknown>;

  return {
    animalsEn: animals[0] && animals[1] ? [animals[0], animals[1]] : undefined,
    powersEn: stringArray(data.powersEn, draft.powers.length),
    outfitEn: stringArray(data.outfitEn, draft.outfit.length),
    personalityEn: englishOrUndefined(data.personalityEn),
    description: description && descriptionOk ? description : undefined,
    stats:
      data.stats && typeof data.stats === 'object'
        ? {
            strength: clampStar(s.strength, 3),
            speed: clampStar(s.speed, 3),
            wisdom: clampStar(s.wisdom, 3),
            humor: clampStar(s.humor, 3),
          }
        : undefined,
  };
}

export async function enhanceHero(provider: LiveProvider, draft: HeroDraft, lang: Lang = 'he'): Promise<HeroEnhancement> {
  // The choices in the hero's language (the hero keeps Hebrew labels; English names are only for the model).
  const input = JSON.stringify({
    heroName: draft.name,
    animals: draft.animals.map((a) => animalName(a, lang)),
    powers: draft.powers.map((p) => heroItemName(p, 'power', lang)),
    outfit: draft.outfit.map((o) => heroItemName(o, 'outfit', lang)),
    personality: personalityText(draft.personality ?? '', lang),
  });
  // The stronger text model, LOW thinking (the owner's decision after a side-by-side test, Dec 2026): natural Hebrew, it uses
  // the child's personality / wear / powers – the light one made Hebrew mistakes; ~3 s instead of ~1 s (full thinking ~5.6 s).
  // Busy / slow → the light one, as before.
  return parseEnhancement(await provider.generateJson(enhancerInstructions(lang), input, { quality: 'best', thinking: 'low' }), draft, lang);
}
