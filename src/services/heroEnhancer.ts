import type { HeroDraft, PowerStats, StarRating } from '../types/hero';
import type { HeroTranslations } from './promptBuilder';
import type { LiveProvider } from './providers/types';
import { containsHebrew, softenText } from './safety';

/**
 * Prompt Enhancer: one text-model call that translates the child's Hebrew choices into short visual
 * English phrases and writes the Hebrew bio + stats. The CharacterBible itself is then assembled
 * deterministically by promptBuilder, so structure and style anchors never drift.
 */

export interface HeroEnhancement extends HeroTranslations {
  descriptionHe?: string;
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
Rules: everything must be kid-safe and upbeat. Turn anything violent, scary or inappropriate into a playful,
cartoonish, slapstick version (weapons -> glowing magic or silly foam gadgets, no blood, no death, no horror).
Swords, clubs and magic are fine if glowing and cartoonish. English phrases must contain no Hebrew.`;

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
export function parseEnhancement(raw: string, draft: HeroDraft): HeroEnhancement {
  let data: Record<string, unknown>;
  try {
    const cleaned = raw.replace(/^```(?:json)?\s*|\s*```$/g, '');
    data = JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    return {};
  }
  if (!data || typeof data !== 'object') return {};

  const animals = Array.isArray(data.animalsEn) ? data.animalsEn.map(englishOrUndefined) : [];
  const description = typeof data.descriptionHe === 'string' ? softenText(data.descriptionHe.trim()) : '';
  const s = (data.stats ?? {}) as Record<string, unknown>;

  return {
    animalsEn: animals[0] && animals[1] ? [animals[0], animals[1]] : undefined,
    powersEn: stringArray(data.powersEn, draft.powers.length),
    outfitEn: stringArray(data.outfitEn, draft.outfit.length),
    personalityEn: englishOrUndefined(data.personalityEn),
    descriptionHe: description && containsHebrew(description) ? description : undefined,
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

export async function enhanceHero(provider: LiveProvider, draft: HeroDraft): Promise<HeroEnhancement> {
  const input = JSON.stringify({
    heroName: draft.name,
    animals: draft.animals.map((a) => a.nameHe),
    powers: draft.powers,
    outfit: draft.outfit,
    personality: draft.personality ?? '',
  });
  return parseEnhancement(await provider.generateJson(ENHANCER_INSTRUCTIONS, input), draft);
}
