import type { StoryArenaId, StoryTone, VideoActionId, VideoMood } from '../types/hero';

export interface ArenaOption {
  id: StoryArenaId;
  labelHe: string;
  /** Hebrew "where" phrase used inside sentences, e.g. "בעיר העתיד". */
  placeHe: string;
  emoji: string;
  settingEn: string;
  /** Default goofy villain for this arena. */
  villainHe: string;
  villainEn: string;
  villainEmoji: string;
}

export const ARENAS: readonly ArenaOption[] = [
  {
    id: 'future-city',
    labelHe: 'עיר העתיד',
    placeHe: 'בעיר העתיד',
    emoji: '🏙️',
    settingEn: 'a colorful futuristic city with glowing neon signs and flying cars',
    villainHe: 'רובוט מבולבל שגנב את כל הגלידות בעיר',
    villainEn: 'clumsy confused robot holding a pile of ice cream cones',
    villainEmoji: '🤖',
  },
  {
    id: 'magic-jungle',
    labelHe: "ג'ונגל קסום",
    placeHe: "בג'ונגל הקסום",
    emoji: '🌴',
    settingEn: 'a magical glowing jungle with giant flowers, vines and fireflies',
    villainHe: 'קוף ענק ושובב שהחביא את כל הבננות',
    villainEn: 'giant mischievous cartoon monkey hugging a mountain of bananas',
    villainEmoji: '🦍',
  },
  {
    id: 'space',
    labelHe: 'חלל',
    placeHe: 'בחלל הרחוק',
    emoji: '🚀',
    settingEn: 'outer space with colorful planets, twinkling stars and a cozy rocket',
    villainHe: 'חייזר קטן ורטנן שכיבה את כל הכוכבים',
    villainEn: 'tiny grumpy green alien holding a giant light switch',
    villainEmoji: '👾',
  },
  {
    id: 'underwater',
    labelHe: 'מתחת למים',
    placeHe: 'מתחת למים',
    emoji: '🐠',
    settingEn: 'a bright underwater coral reef with bubbles, fish and seaweed',
    villainHe: 'תמנון עצבני שקשר את כל האצות בקשרים',
    villainEn: 'grumpy cartoon octopus tangled in seaweed knots',
    villainEmoji: '🐙',
  },
];

export const CUSTOM_ARENA = {
  emoji: '✏️',
  settingEn: 'a whimsical colorful fantasy land',
  villainEn: 'goofy cartoon troublemaker',
  villainEmoji: '🤪',
} as const;

export const STORY_TONES: readonly { id: StoryTone; labelHe: string; emoji: string; moodEn: string }[] = [
  { id: 'funny', labelHe: 'מצחיק', emoji: '🤣', moodEn: 'silly and joyful' },
  { id: 'adventurous', labelHe: 'הרפתקני', emoji: '🗺️', moodEn: 'exciting and heroic' },
  { id: 'bedtime', labelHe: 'רגוע לפני השינה', emoji: '🌙', moodEn: 'calm and cozy, soft pastel night light' },
];

/** Goofy villains only (they end up friends) – see the safety rules in CLAUDE.md. */
export const VILLAIN_IDEAS = [
  'רובוט שובב 🤖',
  'מכשף שאיבד את המשקפיים 🧙',
  'דינוזאור שמפחד מעכברים 🦖',
  'פינגווין שגנב את כל הגלידות 🐧',
  'חייזר שאיבד את החללית 👽',
  'פיראט מבולבל בלי מפה 🏴‍☠️',
  'מכונת עוגות שהשתגעה 🎂',
  'חתול ענק שרק רוצה ליטוף 😺',
];

export const PAGE_COUNTS = [3, 5, 10] as const;

export interface VideoActionOption {
  id: VideoActionId;
  labelHe: string;
  emoji: string;
  actionEn: string;
}

export const VIDEO_ACTIONS: readonly VideoActionOption[] = [
  { id: 'fly', labelHe: 'עף בשמיים', emoji: '🕊️', actionEn: 'flying fast through the sky, looping between fluffy clouds' },
  { id: 'victory-dance', labelHe: 'ריקוד ניצחון', emoji: '💃', actionEn: 'doing a funny happy victory dance' },
  {
    id: 'fight-villain',
    labelHe: 'נלחם בנבל',
    emoji: '⚔️',
    actionEn: 'bravely outsmarting a goofy cartoon robot villain with glowing magic, the robot tumbles over harmlessly',
  },
];

export const VIDEO_MOODS: readonly { id: VideoMood; labelHe: string; emoji: string; moodEn: string; settingEn: string }[] = [
  { id: 'epic', labelHe: 'אפי', emoji: '⚡', moodEn: 'epic and heroic', settingEn: 'a bright city skyline at golden sunset' },
  { id: 'funny', labelHe: 'מצחיק', emoji: '🤪', moodEn: 'silly and playful', settingEn: 'a candy-colored cartoon park' },
  { id: 'magical', labelHe: 'קסום', emoji: '✨', moodEn: 'magical and sparkly', settingEn: 'a glowing magical sky full of sparkles' },
  { id: 'calm', labelHe: 'רגוע', emoji: '☁️', moodEn: 'calm and dreamy', settingEn: 'a soft blue sky with fluffy clouds' },
];

export const STORY_LOADING_MESSAGES = [
  '📖 כותבים את העמוד הראשון...',
  '🖍️ מציירים את הסצנות...',
  '🦸 הגיבור מתאמן על הפוזה...',
  '✨ מוסיפים קצת קסם...',
];

export const VIDEO_LOADING_MESSAGES = [
  '🎬 מכינים את המצלמה...',
  '💡 מדליקים את האורות...',
  '🦸 הגיבור מתחמם...',
  '🎞️ מחברים את הסצנות...',
];
