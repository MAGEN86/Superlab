import type { Lang } from '../i18n';
/**
 * Core domain types for "מעבדת גיבורי-העל".
 * UI text is Hebrew; AI-facing fields (CharacterBible, prompts) are English.
 */

/** ISO-8601 timestamp string, e.g. "2026-11-26T14:00:00.000Z". */
export type ISODateString = string;

/** One of the two animals fused into a hero. `id` is a preset key or "custom". */
export interface AnimalChoice {
  id: string;
  /** Hebrew display name, e.g. "אריה". */
  nameHe: string;
  /** English name for prompts. Missing for free-text animals (translated later by the AI layer). */
  nameEn?: string;
  emoji: string;
}

/** Image art style – chosen by the child; a new hero starts as "epic" (גיבור על – the first tile, ART_STYLES[0]). */
export type ArtStyle = 'comic' | 'pixar' | 'epic' | 'anime' | 'watercolor' | 'plush' | 'clay' | 'pixel' | 'crayon';

/**
 * How the two animals are fused.
 * - top-bottom: animal 1 = head/arms/wings/upper torso, animal 2 = the body. The body animal picks the body plan
 *   (services/bodyPlan.ts): four legs → centaur, an animal that stands up → upright hero, sea → tail / tentacles…
 * - bottom-top: swapped
 * - free: the AI decides
 */
export type FusionLayout = 'top-bottom' | 'bottom-top' | 'free';

/** 1–5 star ratings shown on the hero card. */
export type StarRating = 1 | 2 | 3 | 4 | 5;

export interface PowerStats {
  strength: StarRating;
  speed: StarRating;
  wisdom: StarRating;
  humor: StarRating;
}

/** Everything the child picked in the Creator screen (Hebrew, raw input). */
export interface HeroDraft {
  animals: [AnimalChoice, AnimalChoice];
  fusionLayout: FusionLayout;
  artStyle: ArtStyle;
  name: string;
  /** Super-powers: preset labels + free text, Hebrew. */
  powers: string[];
  /** Outfit, accessories and gear, Hebrew. */
  outfit: string[];
  /** Main costume colors as hex strings, e.g. ["#7c3aed", "#facc15"]. */
  colors: string[];
  /** Optional personality trait, e.g. "אוהב לרקוד". */
  personality?: string;
}

/**
 * Stable English visual description of the hero (see the ai-character-consistency skill).
 * Generated once from the HeroDraft and injected verbatim into every image / video prompt.
 */
export interface CharacterBible {
  /** 2–3 English sentences: exact animal-fusion anatomy, including the body layout. */
  visualSummary: string;
  /** Exact outfit, colors, emblem and accessories. */
  costumeAndGear: string;
  /** Fixed art-style anchor sentence appended to every prompt. */
  artStyle: string;
  /** English color names in priority order. */
  colorPalette: string[];
  /** Personality and expression cues, e.g. "cheerful, a bit mischievous". */
  personality: string;
  /** Things the image model must avoid (scary, violent, text, etc.). */
  negativePrompt: string;
}

/** The moment of the hero picture (services/heroScene.ts) – English prompt words. */
export interface HeroScene {
  pose: string;
  expression: string;
  camera: string;
  framing: string;
  setting: string;
  /** Time of day / light, when the setting doesn't already say it. */
  light?: string;
  /** One small extra in the picture (a sidekick, confetti…). */
  extra?: string;
}

export interface Hero extends HeroDraft {
  id: string;
  /** Short, funny bio for the card, in the hero's language. */
  description: string;
  /** The language the hero was made in (its bio; missing = Hebrew, every hero made before English). */
  lang?: Lang;
  stats: PowerStats;
  /** Image URL: remote URL, data: URL, or inline SVG data URL in mock mode. */
  imageUrl: string;
  characterBible: CharacterBible;
  /** Generation seed – "צור מחדש" bumps it to get a different result from the same draft. */
  variant: number;
  /** True when produced by the mock engine (no real AI). */
  isMock: boolean;
  /** The moment of the AI picture (pose, camera, setting…) – the next heroes avoid repeating it. Missing on older heroes. */
  scene?: HeroScene;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

/* ===================== Stories ===================== */

export type StoryArenaId =
  | 'future-city'
  | 'magic-jungle'
  | 'space'
  | 'underwater'
  | 'candy-land'
  | 'dino-island'
  | 'snow-kingdom'
  | 'magic-castle'
  | 'custom';
export type StoryTone = 'funny' | 'adventurous' | 'bedtime' | 'magical' | 'mystery' | 'friendship';

export interface StorySettings {
  arena: StoryArenaId;
  /** Free-text arena in Hebrew when `arena === "custom"`. */
  customArena?: string;
  /** Optional villain / challenge, Hebrew. */
  villain?: string;
  /** Optional: the child's own idea of what happens in the story (Hebrew, softened for safety). */
  plot?: string;
  tone: StoryTone;
  /** Number of book pages, 3–5. */
  /** 3, 5 or 10 in the story form; 4 still exists in older saved stories. */
  pageCount: 3 | 4 | 5 | 10;
}

export interface StoryPage {
  pageNumber: number;
  /** Readable Hebrew text for the page (also used for TTS). */
  text: string;
  /** English scene prompt (built on top of the CharacterBible). */
  imagePrompt: string;
  imageUrl: string;
}

/** A second hero from the gallery who joins the story (a copy of the name, so the book still reads well if they are deleted). */
export interface StoryFriend {
  heroId: string;
  name: string;
}

export interface Story {
  id: string;
  /** The hero whose story this is (the book is listed under both heroes when there is a friend). */
  heroId: string;
  friend?: StoryFriend;
  /** The book's language (title, pages, read-aloud, reading direction; missing = Hebrew). */
  lang?: Lang;
  /** Title in the book's language. */
  title: string;
  /** The child's nickname when the book was made ("הפרופיל שלי") – the cover says "מאת …". Missing = no line. */
  author?: string;
  settings: StorySettings;
  pages: StoryPage[];
  isMock: boolean;
  /**
   * Read-aloud niqqud of texts the book shows without it (the title, the end page; an old book's pages): plain
   * read-aloud text → the same text with niqqud. Made with the book (or on its first reading) → no text call again.
   */
  speech?: Record<string, string>;
  createdAt: ISODateString;
}

/* ===================== Video ===================== */

export type VideoActionId = 'fly' | 'victory-dance' | 'fight-villain' | 'custom';
export type VideoMood = 'epic' | 'funny' | 'magical' | 'calm';

export interface VideoSettings {
  action: VideoActionId;
  customAction?: string;
  mood: VideoMood;
}

export interface VideoClip {
  id: string;
  heroId: string;
  settings: VideoSettings;
  /** Real video URL from an Image-to-Video API, if available. */
  videoUrl?: string;
  /** When true, the UI plays the client-side animated fallback instead. */
  isFallback: boolean;
  /** Hebrew captions shown during the fallback animation. */
  captions: string[];
  createdAt: ISODateString;
}
