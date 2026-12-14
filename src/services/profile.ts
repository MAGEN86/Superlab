import type { Lang } from '../i18n';
import type { KidProfile, ProfileAge, ProfileGender } from '../types/profile';
import { softenText } from './safety';

/** Longest nickname (fits the header, the greeting and a book cover). */
export const MAX_PROFILE_NAME = 16;

export const PROFILE_AGES: readonly ProfileAge[] = ['4-6', '7-9', '10+'];
export const PROFILE_GENDERS: readonly ProfileGender[] = ['girl', 'boy'];

/** Lab emoji the child can pick as a picture (no real photos – Google Play Families). */
export const PROFILE_EMOJIS = ['🧑‍🔬', '🦸', '🦉', '🦁', '🐯', '🐼', '🦊', '🐸', '🦄', '🐲', '🐙', '🤖', '👽', '🚀', '⚡', '🌈'] as const;

/** Rude words a nickname must not contain (Hebrew + English, lowercase). Kept short: the field is the child's own. */
const BLOCKED = ['זין', 'כוס', 'זונה', 'מזדיין', 'שרמוט', 'בן זונה', 'חרא', 'מניאק', 'fuck', 'shit', 'bitch', 'dick', 'pussy', 'sex', 'סקס', 'porn', 'פורנו', 'נאצי', 'nazi', 'hitler', 'היטלר'];

/**
 * A nickname as it is saved: letters (any language), digits, spaces, "-" and Hebrew / English apostrophes only;
 * spaces squeezed, at most MAX_PROFILE_NAME characters. '' = nothing usable (or a rude word).
 */
export function cleanProfileName(raw: string): string {
  const name = raw
    .replace(/[^\p{L}\p{M}\p{N} '\-׳״"]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_PROFILE_NAME)
    .trim();
  if (!name) return '';
  const lower = name.toLowerCase();
  const plain = lower.replace(/[\s'\-׳״"]/g, '');
  if (BLOCKED.some((word) => lower.includes(word) || plain.includes(word.replace(/\s/g, '')))) return '';
  return softenText(name) === name ? name : '';
}

const TITLES_HE = { girl: ['ד״ר', 'פרופסור', 'המדענית', 'הממציאה', 'הקפטנית'], boy: ['ד״ר', 'פרופסור', 'המדען', 'הממציא', 'הקפטן'] } as const;
const TITLES_EN = ['Dr.', 'Professor', 'Captain', 'Inventor', 'Agent'] as const;
const WORDS_HE = ['נמר', 'זיקית', 'ברק', 'כוכב', 'דולפין', 'פנדה', 'שועל', 'נשר', 'צב-על', 'טורנדו', 'קשת', 'זיקוק', 'צפרדע'] as const;
const WORDS_EN = ['Tiger', 'Chameleon', 'Lightning', 'Star', 'Dolphin', 'Panda', 'Fox', 'Eagle', 'Tornado', 'Rainbow', 'Comet', 'Frog'] as const;

/** 🎲 A fun lab nickname ("ד״ר נמר", "Captain Comet"). `random` is for tests. */
export function suggestProfileName(lang: Lang, gender?: ProfileGender, random: () => number = Math.random): string {
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length) % list.length];
  if (lang === 'en') return `${pick(TITLES_EN)} ${pick(WORDS_EN)}`;
  const titles = gender === 'boy' ? TITLES_HE.boy : gender === 'girl' ? TITLES_HE.girl : (['ד״ר', 'פרופסור'] as const);
  return `${pick(titles)} ${pick(WORDS_HE)}`;
}

/** Untrusted stored / cloud data → a valid profile (unknown or bad fields are dropped). */
export function normalizeProfile(value: unknown): KidProfile {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const v = value as Record<string, unknown>;
  const profile: KidProfile = {};
  const name = typeof v.name === 'string' ? cleanProfileName(v.name) : '';
  if (name) profile.name = name;
  if (typeof v.emoji === 'string' && (PROFILE_EMOJIS as readonly string[]).includes(v.emoji)) profile.emoji = v.emoji;
  if (PROFILE_GENDERS.includes(v.gender as ProfileGender)) profile.gender = v.gender as ProfileGender;
  if (PROFILE_AGES.includes(v.age as ProfileAge)) profile.age = v.age as ProfileAge;
  if (typeof v.updatedAt === 'string' && !Number.isNaN(Date.parse(v.updatedAt))) profile.updatedAt = v.updatedAt;
  return profile;
}

/** Which copy to keep: the one changed last (a copy without a time loses to one with a time). */
export function newerProfile(a: KidProfile, b: KidProfile): KidProfile {
  const ta = a.updatedAt ? Date.parse(a.updatedAt) : -1;
  const tb = b.updatedAt ? Date.parse(b.updatedAt) : -1;
  return tb > ta ? b : a;
}

/** The book writer's reader (services/storyService.ts) – undefined when the child told nothing about themselves. */
export function storyReader(profile: KidProfile): { age?: ProfileAge; gender?: ProfileGender } | undefined {
  if (!profile.age && !profile.gender) return undefined;
  return { ...(profile.age ? { age: profile.age } : {}), ...(profile.gender ? { gender: profile.gender } : {}) };
}
