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

/** Shared by every style except the locked pixar sentence: kid-safe, friendly, and never a fixed pose (heroScene decides it). */
const STYLE_COMMON = 'expressive friendly face, natural expressive body language, kid-friendly, clean uncluttered composition';

/**
 * Each style says its MEDIUM, line, color, light and texture, and what it is NOT – so the eight looks stay apart
 * (Dec 2026 rewrite). A hero keeps the anchor it was made with (bible.artStyle is stored), so old heroes' books
 * keep their old look. `watercolor` is retired from the picker (replaced by `plush`); its anchor stays for old heroes.
 */
export const STYLE_ANCHORS: Record<ArtStyle, string> = {
  epic: `cinematic semi-realistic superhero movie still, lifelike textures (woven fabric, polished metal, real fur, feathers and scales), believable proportions, cinematic lighting with a soft glowing rim light, gentle depth of field, rich bright hopeful colors, never dark or grim, not a cartoon and not a 3D toy look, high detail, ${STYLE_COMMON}`,
  comic: `classic 2D comic book illustration, thick black ink outlines, flat bold colors with hard-edged cel shadows, halftone dot shading, dynamic action lines and a wordless starburst shape behind the hero, printed comic page look, not 3D, no soft gradients, ${STYLE_COMMON}`,
  pixar: PIXAR_STYLE_ANCHOR,
  anime: `Japanese anime TV-series style, 2D cel animation, clean thin line art, two-tone cel shading with crisp shadow edges, large shiny expressive anime eyes, bright pastel and saturated colors, soft painted anime background, speed lines, not 3D, not a western cartoon, ${STYLE_COMMON}`,
  plush: `soft plush toy character made of fuzzy felt and fleece, visible stitched seams and embroidered details, shiny button eyes, stuffed puffy rounded shapes, all the gear is soft plush too, the scene built like a cozy handmade diorama of fabric, felt and yarn, warm soft lighting, gentle bright colors, not plastic, not clay, ${STYLE_COMMON}`,
  clay: `stop-motion claymation, the hero, props and background all sculpted from colorful modeling clay, visible fingerprint marks and tool dents, chunky rounded shapes, slightly glossy clay surface, miniature handmade set, warm studio lighting with soft shadows, not smooth CGI, not fabric, ${STYLE_COMMON}`,
  pixel: `retro 16-bit pixel art video game scene, crisp square pixels with no anti-aliasing, limited bright palette, flat pixel shading, simple tiled pixel-art game background, no smooth gradients, no realistic detail, ${STYLE_COMMON}`,
  crayon: `a child's crayon and colored-pencil drawing on white paper, as if drawn by a happy seven-year-old, wobbly uneven outlines, waxy crayon strokes with visible paper texture, coloring that goes a little outside the lines, simple childlike shapes, white paper showing between strokes, flat with no shading, not polished, ${STYLE_COMMON}`,
  watercolor:
    "soft watercolor children's picture-book illustration, gentle hand-painted textures, warm cheerful pastel colors, expressive friendly face, natural expressive body language, kid-friendly, clean uncluttered composition",
};

/**
 * A short medium sentence that OPENS every picture prompt of a hero made with the current anchors (models weigh the
 * start of a prompt most; the full anchor still closes it). An older hero (its stored anchor is not one of these)
 * gets no lead – its prompts stay exactly as before.
 */
export const STYLE_LEADS: Record<ArtStyle, string> = {
  epic: 'A cinematic semi-realistic superhero movie still.',
  comic: 'A 2D comic book illustration with thick black ink outlines.',
  pixar: 'A 3D computer-animated movie frame (a glossy CGI render, like a Pixar film) – the hero and the background are 3D.',
  anime: 'A 2D Japanese anime TV screenshot with flat cel-shaded colors and crisp line art – the background too.',
  plush: 'A handmade plush toy scene: the hero is a soft stuffed toy.',
  clay: 'A photo of a stop-motion claymation set – the hero and the whole background are sculpted from modeling clay.',
  pixel: 'Chunky low-resolution 16-bit pixel art with big visible square pixels – the background too, with no text and no game interface.',
  crayon: "A child's crayon drawing on white paper.",
  watercolor: '',
};

/**
 * What opens the prompt (with a trailing space): the lead sentence AND the full style ("Art style: …") – a test in
 * Dec 2026 showed a lead alone at the start was too weak against the long hero description (pixar / anime / clay /
 * pixel all came out the same painted picture). The anchor still closes the prompt too. '' for an older hero.
 */
export function styleLead(bible: Pick<CharacterBible, 'artStyle'>): string {
  const id = (Object.keys(STYLE_ANCHORS) as ArtStyle[]).find((k) => STYLE_ANCHORS[k] === bible.artStyle);
  const lead = id ? STYLE_LEADS[id] : '';
  return lead ? `${lead} Art style: ${bible.artStyle}. ` : '';
}

export const NEGATIVE_PROMPT =
  'blood, gore, injury, scary, horror, creepy, dark gloomy mood, burning ruins, destroyed city, realistic weapons violence, death, text, letters, watermark, extra limbs, missing limbs, missing arm, missing leg, three legs, fused limbs, deformed anatomy';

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
    return `A heroic hybrid creature that playfully blends a ${first} and a ${second} into one body, mixing the most recognizable features of both animals. It keeps exactly the same body plan, proportions and face in every scene.`;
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
  const powerText = powers.length ? ` Shows off ${joinList(powers)} with glowing magic effects.` : '';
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
      `${styleLead(bible)}${bible.visualSummary} ${bible.costumeAndGear} Personality: ${bible.personality}. Full body hero portrait, centered, facing the viewer. ${bible.artStyle}.`,
    );
  }
  // The moment comes FIRST (models weigh the start of a prompt most) – otherwise every hero stands the same way.
  const light = scene.light ? `, ${scene.light}` : '';
  const extra = scene.extra ? ` In the picture: ${scene.extra}.` : '';
  return sanitizePrompt(
    `${styleLead(bible)}An action moment, not a standing pose: the hero is ${scene.pose}, ${scene.expression}. ${bible.visualSummary} ${bible.costumeAndGear} Personality: ${bible.personality}. Camera: ${scene.camera}, ${scene.framing}. Setting: ${scene.setting}${light}.${extra} One single character in one single picture (no panels, no writing), and the whole character is visible inside the frame. ${bible.artStyle}.`,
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
  /** The look of everyone else in the picture – the same words on every page they are in, so they never change. */
  others?: string;
  /** Camera / framing, e.g. "a low angle looking up" (a different one from page to page). */
  camera?: string;
}

/** Camera of every book page in turn: the pages of one book never all look the same. */
const PAGE_CAMERAS = [
  'a wide view: the hero inside a big, detailed world',
  'a medium view from a three-quarter angle',
  'a low angle looking up, full of energy',
  'a close view: the hero fills most of the picture and the expression is very clear',
  'a high view looking down on the whole scene',
] as const;

export const pageCamera = (index: number, total: number): string =>
  index === total - 1 && total > 1 ? 'a warm medium view, everyone together' : PAGE_CAMERAS[index % PAGE_CAMERAS.length];

/** What every book picture obeys. The phone shows the middle of the square – nothing important at the top / bottom edge. */
const PAGE_RULES =
  'Show a super-power only if the scene says so. One single picture that fills the whole square: no panels, no frame, no speech bubbles, no writing. Keep faces and the main action away from the top and bottom edges.';

/** "in a cozy kitchen", but "beside a tall bookshelf" as it is. */
const where = (setting: string): string =>
  /^(in|inside|on|at|by|near|next to|beside|under|underneath|beneath|below|above|over|behind|between|among|outside|high|deep|along|around|in front of)\b/i.test(setting) ? setting : `in ${setting}`;

const moodOf = (scene: SceneSpec): string => (scene.mood ? `, ${scene.mood} mood` : '');

const sceneExtras = (scene: SceneSpec): string =>
  `${scene.others ? ` Also in the picture: ${scene.others}.` : ''}${scene.camera ? ` Camera: ${scene.camera}.` : ''}`;

/**
 * Story page prompt: the same hero description every time, only the scene changes.
 * The page's moment comes FIRST and the reference is called a character sheet: side by side (Dec 2026) the model otherwise
 * pasted the hero picture itself on every page – same pose, same wings, same flames, only the background new.
 */
export function buildScenePrompt(bible: CharacterBible, scene: SceneSpec): string {
  return sanitizePrompt(
    `${styleLead(bible)}A brand-new picture. The attached picture is only a character sheet: it shows WHO the hero is (face, body, colors, costume). Do not edit it, and do not reuse its pose, camera angle, background or magic effects. The scene: the hero is ${scene.action} ${where(scene.setting)}${moodOf(scene)}. The hero's whole body does this action – arms, legs, wings and head are in different positions than in the attached picture.${sceneExtras(scene)} The hero: ${bible.visualSummary} ${bible.costumeAndGear} The hero appears only once. ${PAGE_RULES} ${bible.artStyle}.`,
  );
}

/**
 * Story page with TWO heroes (a friend from the gallery joins). Both bibles verbatim; the first hero's style anchor
 * wins so the whole book keeps one look. Sent with both hero pictures as references, in the same order.
 */
export function buildDuoScenePrompt(bible: CharacterBible, friend: CharacterBible, scene: SceneSpec): string {
  return sanitizePrompt(
    `${styleLead(bible)}A brand-new picture of two different superhero characters, both fully visible and clearly separate. The attached pictures are only character sheets: the first shows WHO Hero 1 is and the second WHO Hero 2 is (face, body, colors, costume). Do not edit them, and do not reuse their poses, camera angles, backgrounds or magic effects. The scene: the two heroes, best friends, are ${scene.action} together ${where(scene.setting)}${moodOf(scene)}. Their whole bodies do this action, in different positions than in the attached pictures.${sceneExtras(scene)} Hero 1: ${bible.visualSummary} ${bible.costumeAndGear} Hero 2: ${friend.visualSummary} ${friend.costumeAndGear} Each hero appears only once, and both are drawn in the same art style. ${PAGE_RULES} ${bible.artStyle}.`,
  );
}

/** Image-to-video prompt (16:9, ~10s, action → close-up hero shot, like the Sample videos). */
export function buildVideoPrompt(bible: CharacterBible, scene: SceneSpec): string {
  return sanitizePrompt(
    `${styleLead(bible)}${bible.visualSummary} ${bible.costumeAndGear} Scene: the hero is ${scene.action} ${where(scene.setting)}${moodOf(scene)}. Same character design as the reference image. ${bible.artStyle}. Short 10-second 16:9 animated clip, smooth dynamic camera motion, playful cartoon action with sparkles, ending on a heroic close-up of the hero smiling.`,
  );
}
