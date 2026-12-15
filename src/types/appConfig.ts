import { DEFAULT_VOICES, TTS_VOICES } from '../data/ttsVoices';

/** A voice the owner may pick (anything else → the fallback). */
export const knownVoice = (v: unknown, fallback: string): string => (TTS_VOICES.some((x) => x.id === v) ? (v as string) : fallback);

/**
 * Settings + content the owner manages on the admin page. Stored in Supabase (`app_config`), validated by the
 * server (api/lab.ts `sanitizeConfig` – keep the two shapes in sync) and served to everyone at start-up.
 */

export interface CatalogItem {
  /** Lowercase letters, digits and '-' (custom items start with "custom-"). */
  id: string;
  labelHe: string;
  /** English words for the AI prompts (the CharacterBible is English). */
  labelEn: string;
  emoji: string;
}

export interface CatalogList {
  added: CatalogItem[];
  /** Ids of built-in (or added) items that are hidden from the pickers. */
  hidden: string[];
}

export type CatalogKind = 'animals' | 'powers' | 'wear' | 'gear';

export interface AppConfig {
  catalog: Record<CatalogKind, CatalogList> & {
    /** Personality ideas are plain Hebrew phrases (hidden = the phrase itself). */
    personality: { added: string[]; hidden: string[] };
  };
  /** hall = 🏛️ the Hall of Heroes is open to everyone (off: only the owner sees it, to try it first). */
  features: { story: boolean; coloring: boolean; readAloud: boolean; hall: boolean };
  limits: { imagesPerUserPerDay: number; requestsPerMinute: number };
  /** Credits per AI picture (0 = free) and the welcome gift of a new user. */
  credits: { perImage: number; signupGift: number };
  /** Short message shown at the top of the lab ('' = none). */
  announcement: string;
  /** 🎙️ Read-aloud voices (Gemini TTS, data/ttsVoices.ts): the books', and פרופסור ינשופי's for the battle questions. */
  voices: { story: string; questions: string };
}

export const DEFAULT_APP_CONFIG: AppConfig = {
  catalog: {
    animals: { added: [], hidden: [] },
    powers: { added: [], hidden: [] },
    wear: { added: [], hidden: [] },
    gear: { added: [], hidden: [] },
    personality: { added: [], hidden: [] },
  },
  features: { story: true, coloring: true, readAloud: true, hall: false },
  limits: { imagesPerUserPerDay: 40, requestsPerMinute: 30 },
  // Gift = 5 pictures: e.g. a hero + a book of 4 pages (coloring pages are free).
  credits: { perImage: 1, signupGift: 5 },
  announcement: '',
  voices: { ...DEFAULT_VOICES },
};
