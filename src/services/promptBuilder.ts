import type { HeroScene } from '../types/hero';
import { bodyPlanSentence } from './bodyPlan';
import { ANIMALS, COLORS, OUTFIT, POWERS } from '../data/options';
import type { AnimalChoice, ArtStyle, CharacterBible, HeroDraft } from '../types/hero';
import { containsHebrew, sanitizePrompt, softenText } from './safety';
import { translateAnimal, translatePhrase } from './translate';
import { COLORING_PAGE_ANCHOR } from '../data/coloringAnchor';

/**
 * Hebrew Creator choices → English CharacterBible (see .claude/skills/ai-character-consistency).
 * Never put raw Hebrew into image/video prompts.
 */

/** Exact anchor from the ai-character-consistency skill. */
export const PIXAR_STYLE_ANCHOR =
  '3D Pixar-style animated movie character, vibrant saturated colors, expressive friendly face, heroic dynamic pose, soft studio lighting, kid-friendly, high detail, clean uncluttered composition';

export const STYLE_ANCHORS: Record<ArtStyle, string> = {
  comic:
    'bold-outline colorful comic book cartoon illustration, vibrant saturated rainbow colors, glowing sparkles and light effects, expressive friendly face, natural expressive body language, kid-friendly, high detail, clean uncluttered composition',
  pixar: PIXAR_STYLE_ANCHOR,
  epic: 'cinematic semi-realistic superhero movie still, bright warm golden-hour lighting, vibrant colors, expressive friendly face, natural expressive body language, kid-friendly, high detail, clean uncluttered composition',
  anime:
    'bright Japanese anime cartoon style, clean cel shading, big sparkling expressive eyes, vibrant pastel and saturated colors, dynamic speed lines, natural expressive body language, kid-friendly, high detail, clean uncluttered composition',
  watercolor:
    "soft watercolor children's picture-book illustration, gentle hand-painted textures, warm cheerful pastel colors, expressive friendly face, natural expressive body language, kid-friendly, clean uncluttered composition",
  clay:
    'cute claymation stop-motion character made of colorful modeling clay, soft rounded shapes, visible fingerprint texture, warm studio lighting, expressive friendly face, natural expressive body language, kid-friendly, high detail, clean uncluttered composition',
  pixel:
    'colorful retro 16-bit pixel art video game character, crisp pixels, bright saturated palette, simple pixel background, natural expressive body language, kid-friendly, clean uncluttered composition',
  crayon:
    "cheerful child's crayon and colored-pencil drawing on white paper, playful wobbly lines, bright waxy colors, expressive friendly face, natural expressive body language, kid-friendly, clean uncluttered composition",
};

export const NEGATIVE_PROMPT =
  'blood, gore, injury, scary, horror, creepy, dark gloomy mood, burning ruins, destroyed city, realistic weapons violence, death, text, letters, watermark, extra limbs, deformed anatomy';

export const FALLBACK_ANIMAL = 'magical fantasy creature';
export const FALLBACK_POWER = 'a secret sparkly super-power';
export const FALLBACK_GEAR = 'a fun custom gadget';
export const DEFAULT_PERSONALITY = 'cheerful, brave and a little goofy';

/**
 * English translations of the child's free-text items, produced by the Live text model.
 * Arrays are index-aligned with the draft (animals / powers / outfit).
 */
export interface HeroTranslations {
  animalsEn?: [string, string];
  powersEn?: string[];
  outfitEn?: string[];
  personalityEn?: string;
}

/** Use a translation only if it is non-empty English. */
function usable(text: string | undefined): string | undefined {
  const t = text?.trim();
  return t && !containsHebrew(t) ? softenText(t) : undefined;
}

/** English animal name: preset → live translation → offline dictionary → neutral fallback. */
export function animalEn(animal: AnimalChoice, translated?: string): string {
  return (
    animal.nameEn ??
    ANIMALS.find((a) => a.id === animal.id)?.nameEn ??
    usable(translated) ??
    translateAnimal(softenText(animal.nameHe)) ??
    FALLBACK_ANIMAL
  );
}

function itemsEn(
  labelsHe: string[],
  options: readonly { labelHe: string; labelEn: string }[],
  translated: string[] | undefined,
  fallback: string,
): string[] {
  const out = labelsHe.map(
    (label, i) =>
      options.find((o) => o.labelHe === label)?.labelEn ??
      usable(translated?.[i]) ??
      translatePhrase(softenText(label)) ??
      fallback,
  );
  return [...new Set(out)];
}

function joinList(items: string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

export function colorNamesEn(hexes: string[]): string[] {
  const names = hexes.map((hex) => COLORS.find((c) => c.hex === hex)?.nameEn ?? 'bright');
  return names.length ? names : ['bright red', 'royal blue', 'golden yellow'];
}

const PERSONALITY_MAP: [RegExp, string][] = [
  [/לרקוד|ריקוד|רוקד/, 'loves to dance'],
  [/שובב/, 'a little mischievous'],
  [/אמיץ/, 'very brave'],
  [/מצחיק|צחוק/, 'makes everyone laugh'],
  [/חכם|סקרן/, 'smart and curious'],
  [/ביישן/, 'a bit shy but kind'],
  [/עצלן|ישנוני/, 'sleepy and relaxed'],
  [/רעב|אוכל/, 'always hungry for snacks'],
];

export function personalityEn(hebrew: string | undefined, translated?: string): string {
  const live = usable(translated);
  if (live) return live;
  if (!hebrew?.trim()) return DEFAULT_PERSONALITY;
  const hits = PERSONALITY_MAP.filter(([re]) => re.test(hebrew)).map(([, en]) => en);
  return hits.length ? `cheerful, ${hits.join(', ')}` : DEFAULT_PERSONALITY;
}

export function buildVisualSummary(draft: HeroDraft, t: HeroTranslations = {}): string {
  const first = animalEn(draft.animals[0], t.animalsEn?.[0]);
  const second = animalEn(draft.animals[1], t.animalsEn?.[1]);

  if (draft.fusionLayout === 'free') {
    return `A heroic cartoon hybrid creature that playfully blends a ${first} and a ${second} into one body, mixing the most recognizable features of both animals. It keeps exactly the same body plan, proportions and face in every scene.`;
  }
  // The body animal decides the body plan (four legs → centaur, stands up → upright hero, sea → tail / tentacles…).
  const [headIdx, bodyIdx] = draft.fusionLayout === 'bottom-top' ? [1, 0] : [0, 1];
  const names = [first, second];
  return bodyPlanSentence(draft.animals[headIdx], names[headIdx], draft.animals[bodyIdx], names[bodyIdx]);
}

export function buildCostumeAndGear(draft: HeroDraft, t: HeroTranslations = {}): string {
  const gear = itemsEn(draft.outfit, OUTFIT, t.outfitEn, FALLBACK_GEAR);
  const powers = itemsEn(draft.powers, POWERS, t.powersEn, FALLBACK_POWER);
  const parts = [
    gear.length ? `wearing ${joinList(gear)}` : 'wearing a sleek superhero suit',
    `in a ${joinList(colorNamesEn(draft.colors))} color scheme`,
    'with a small round golden star emblem on the chest',
  ];
  const powerText = powers.length ? ` Shows off ${joinList(powers)} with glowing cartoon magic effects.` : '';
  return `${parts.join(', ')}.${powerText}`;
}

export function buildCharacterBible(draft: HeroDraft, t: HeroTranslations = {}): CharacterBible {
  return {
    visualSummary: sanitizePrompt(buildVisualSummary(draft, t)),
    costumeAndGear: sanitizePrompt(buildCostumeAndGear(draft, t)),
    artStyle: STYLE_ANCHORS[draft.artStyle],
    colorPalette: colorNamesEn(draft.colors),
    personality: sanitizePrompt(personalityEn(draft.personality, t.personalityEn)),
    negativePrompt: NEGATIVE_PROMPT,
  };
}

/* ---------------- Prompts (bible injected verbatim + only the new scene) ---------------- */

/**
 * The hero's main picture. `scene` (pose, expression, camera, framing, setting – see heroScene.ts) makes every hero a
 * different moment and leads the prompt; without it (older callers) a classic centered portrait.
 */
export function buildHeroImagePrompt(bible: CharacterBible, scene?: HeroScene): string {
  if (!scene) {
    return sanitizePrompt(
      `${bible.visualSummary} ${bible.costumeAndGear} Personality: ${bible.personality}. Full body hero portrait, centered, facing the viewer. ${bible.artStyle}.`,
    );
  }
  // The moment comes FIRST (models weigh the start of a prompt most) – otherwise every hero stands the same way.
  const light = scene.light ? `, ${scene.light}` : '';
  const extra = scene.extra ? ` In the picture: ${scene.extra}.` : '';
  return sanitizePrompt(
    `An action moment, not a standing pose: the hero is ${scene.pose}, ${scene.expression}. ${bible.visualSummary} ${bible.costumeAndGear} Personality: ${bible.personality}. Camera: ${scene.camera}, ${scene.framing}. Setting: ${scene.setting}${light}.${extra} The whole character is visible inside the frame. ${bible.artStyle}.`,
  );
}

/** Fixed anchor for printable pages – replaces the color style anchor (a coloring page must have no color). */
export { COLORING_PAGE_ANCHOR };

/**
 * Coloring page = the hero picture itself, traced (see .claude/skills/coloring-page).
 * Sent together with the hero image as reference: keep composition, pose, background and every detail.
 */
export function buildColoringPrompt(bible: CharacterBible): string {
  return sanitizePrompt(
    `Convert this exact image into a black and white coloring book page. Keep the exact same composition, framing, pose, character design, background and every object (${bible.visualSummary} ${bible.costumeAndGear}) - trace it faithfully, do not redraw, simplify or move anything. Turn colors, glows and textures into clean closed outline shapes (spots, stones and patterns become outlined areas to color). ${COLORING_PAGE_ANCHOR}.`,
  );
}

export interface SceneSpec {
  /** English action, e.g. "flying over the rooftops". */
  action: string;
  /** English setting, e.g. "a colorful futuristic city at sunset". */
  setting: string;
  /** English mood, e.g. "joyful and exciting". */
  mood?: string;
}

/** Story page / scene prompt: same hero description every time, only the scene changes. */
export function buildScenePrompt(bible: CharacterBible, scene: SceneSpec): string {
  const mood = scene.mood ? `, ${scene.mood} mood` : '';
  return sanitizePrompt(
    `${bible.visualSummary} ${bible.costumeAndGear} Scene: the hero is ${scene.action} in ${scene.setting}${mood}. Same character design as the reference image. ${bible.artStyle}.`,
  );
}

/**
 * Story page with TWO heroes (a friend from the gallery joins). Both bibles verbatim; the first hero's style anchor
 * wins so the whole book keeps one look. Sent with both hero pictures as references, in the same order.
 */
export function buildDuoScenePrompt(bible: CharacterBible, friend: CharacterBible, scene: SceneSpec): string {
  const mood = scene.mood ? `, ${scene.mood} mood` : '';
  return sanitizePrompt(
    `Two different superhero characters together in one picture, both fully visible and clearly separate. Hero 1: ${bible.visualSummary} ${bible.costumeAndGear} Hero 2: ${friend.visualSummary} ${friend.costumeAndGear} Scene: the two heroes are best friends, ${scene.action} side by side in ${scene.setting}${mood}. Hero 1 looks exactly like the first reference image and Hero 2 exactly like the second one. ${bible.artStyle}.`,
  );
}

/** Image-to-video prompt (16:9, ~10s, action → close-up hero shot, like the Sample videos). */
export function buildVideoPrompt(bible: CharacterBible, scene: SceneSpec): string {
  return sanitizePrompt(
    `${buildScenePrompt(bible, scene)} Short 10-second 16:9 animated clip, smooth dynamic camera motion, playful cartoon action with sparkles, ending on a heroic close-up of the hero smiling.`,
  );
}
