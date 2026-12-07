import { ARENAS, STORY_TONES, VILLAIN_IDEAS, type ArenaOption } from '../data/adventureOptions';
import { ANIMALS, ART_STYLES, OUTFIT, POWERS, type ColorOption, type LabeledOption } from '../data/options';
import type { AnimalChoice, ArtStyle, StoryTone } from '../types/hero';
import type { Lang } from './index';

/**
 * Names of the option lists (data/) in the app language.
 *
 * Saved heroes and drafts keep their values exactly as before (Hebrew labels, ids): only what is SHOWN changes.
 * The `labelEn` / `nameEn` fields of the data are prompt words for the AI ("glowing laser-beam eyes"), so the
 * short English names a child reads live here. Anything without one (the owner's additions, free text) falls back
 * to its prompt words – or to the Hebrew when there are none.
 */

const capitalize = (text: string) => (text ? text[0].toUpperCase() + text.slice(1) : text);

/** Animals whose prompt words are not a good display name. */
const ANIMAL_EN: Record<string, string> = {
  dinosaur: 'T-rex',
  rhino: 'Rhino',
  mammoth: 'Mammoth',
  brontosaurus: 'Brontosaurus',
};

const POWER_EN: Record<string, string> = {
  flight: 'Flying',
  'laser-eyes': 'Laser eyes',
  'super-strength': 'Super strength',
  invisible: 'Invisible',
  'fire-water': 'Fire & water magic',
  'super-speed': 'Super speed',
  'hypno-dance': 'Hypno dance',
  ice: 'Ice & snow',
  teleport: 'Teleporting',
  shield: 'Force shield',
  'grow-shrink': 'Grow & shrink',
  'animal-talk': 'Talks to animals',
  'super-jump': 'Super jump',
  plants: 'Flowers & plants',
  weather: 'Weather control',
  stretch: 'Stretchy body',
  healing: 'Healing',
  magnet: 'Magnet power',
  'magic-song': 'Magic song',
};

/** Wear and gear share one list (OUTFIT); 'shield' is a power AND a piece of gear, so they stay apart. */
const OUTFIT_EN: Record<string, string> = {
  cape: 'Cape',
  mask: 'Mask',
  armor: 'Armor',
  goggles: 'Pilot goggles',
  belt: 'Emblem belt',
  helmet: 'Helmet',
  crown: 'Crown',
  'wizard-hat': 'Wizard hat',
  'power-gloves': 'Power gloves',
  'jump-boots': 'Jump boots',
  sneakers: 'Running shoes',
  scarf: 'Flowing scarf',
  ninja: 'Ninja suit',
  'space-suit': 'Space suit',
  sunglasses: 'Sunglasses',
  'robot-wings': 'Robot wings',
  'magic-sword': 'Magic sword',
  club: 'Club',
  shield: 'Shield',
  wand: 'Magic wand',
  bow: 'Glowing bow',
  hammer: 'Giant hammer',
  trident: 'Sea trident',
  boomerang: 'Boomerang',
  lasso: 'Magic rope',
  'bubble-blaster': 'Bubble blaster',
  yoyo: 'Giant yo-yo',
  jetpack: 'Jetpack',
  'gadget-watch': 'Gadget watch',
  'magic-book': 'Spell book',
};

const STYLE_EN: Record<ArtStyle, { label: string; hint: string }> = {
  comic: { label: 'Comic', hint: 'Colorful cartoon' },
  pixar: { label: 'Animated movie', hint: 'Soft, cute 3D' },
  epic: { label: 'Superhero', hint: 'Like a hero movie' },
  anime: { label: 'Anime', hint: 'Big sparkly eyes' },
  watercolor: { label: 'Watercolor', hint: 'Like a picture book' },
  clay: { label: 'Clay', hint: 'Round and soft' },
  pixel: { label: 'Video game', hint: 'Old-school pixels' },
  crayon: { label: 'Crayons', hint: 'As if I drew it myself' },
};

/** Built-in personality ideas: the Hebrew phrase (what the hero keeps) → English. */
const PERSONALITY_EN: Record<string, string> = {
  'אוהב לרקוד 💃': 'Loves to dance 💃',
  'קצת שובב 😜': 'A bit mischievous 😜',
  'אמיץ מאוד 🦁': 'Very brave 🦁',
  'מצחיק את כולם 🤣': 'Makes everyone laugh 🤣',
  'חכם וסקרן 🤓': 'Smart and curious 🤓',
  'חברותי ונדיב 🤗': 'Friendly and generous 🤗',
  'ביישן אבל אמיץ 🙈': 'Shy but brave 🙈',
  'אוהב ממתקים 🍭': 'Loves sweets 🍭',
  'תמיד רעב 🍕': 'Always hungry 🍕',
  'שר כל הזמן 🎤': 'Always singing 🎤',
  'מבולגן ומצחיק 🌪️': 'Messy and funny 🌪️',
  'רגוע ושקט 🧘': 'Calm and quiet 🧘',
  'אלוף בדיחות 🃏': 'Joke champion 🃏',
  'ממציא גאון 🔧': 'Genius inventor 🔧',
  'אוהב טבע 🌳': 'Loves nature 🌳',
  'ישנוני וחמוד 😴': 'Sleepy and cute 😴',
  'מהיר ונמרץ ⚡': 'Fast and full of energy ⚡',
  'מנהיג אמיתי 🏅': 'A true leader 🏅',
};

const VILLAIN_EN: Record<string, string> = {
  'רובוט שובב 🤖': 'A naughty robot 🤖',
  'מכשף שאיבד את המשקפיים 🧙': 'A wizard who lost his glasses 🧙',
  'דינוזאור שמפחד מעכברים 🦖': 'A dinosaur who’s scared of mice 🦖',
  'פינגווין שגנב את כל הגלידות 🐧': 'A penguin who stole all the ice cream 🐧',
  'חייזר שאיבד את החללית 👽': 'An alien who lost his spaceship 👽',
  'פיראט מבולבל בלי מפה 🏴‍☠️': 'A confused pirate with no map 🏴‍☠️',
  'מכונת עוגות שהשתגעה 🎂': 'A cake machine gone crazy 🎂',
  'חתול ענק שרק רוצה ליטוף 😺': 'A giant cat who just wants a pet 😺',
};

const ARENA_EN: Record<string, string> = {
  'future-city': 'Future city',
  'magic-jungle': 'Magic jungle',
  space: 'Space',
  underwater: 'Under the sea',
  'candy-land': 'Candy land',
  'dino-island': 'Dino island',
  'snow-kingdom': 'Snow kingdom',
  'magic-castle': 'Magic castle',
};

const TONE_EN: Record<StoryTone, string> = {
  funny: 'Funny',
  adventurous: 'Adventure',
  bedtime: 'Calm bedtime',
  magical: 'Magical',
  mystery: 'Mystery',
  friendship: 'Friendship',
};

const LOADING_EN = [
  '🧪 Mixing the animals in the lab...',
  '🧵 Sewing the cape...',
  '⚡ Charging the superpowers...',
  '🎨 Painting with the happiest colors...',
  '🦸 Teaching the hero to strike a pose...',
];

const STORY_LOADING_EN = [
  '📖 Writing the first page...',
  '🖍️ Drawing the scenes...',
  '🦸 The hero is practicing the pose...',
  '✨ Adding a little magic...',
];

/* ---------- names in the app language ---------- */

export function animalName(animal: Pick<AnimalChoice, 'id' | 'nameHe' | 'nameEn'>, lang: Lang): string {
  if (lang === 'he') return animal.nameHe;
  return ANIMAL_EN[animal.id] ?? (animal.nameEn ? capitalize(animal.nameEn) : animal.nameHe);
}

/** A power / wear / gear option. */
export function optionName(option: LabeledOption, lang: Lang): string {
  if (lang === 'he') return option.labelHe;
  const fromPowers = POWERS.includes(option) ? POWER_EN[option.id] : OUTFIT_EN[option.id];
  return fromPowers ?? capitalize(option.labelEn);
}

/** A power or outfit item as the hero keeps it (its Hebrew label, or the child's own words). */
export function heroItemName(labelHe: string, kind: 'power' | 'outfit', lang: Lang): string {
  if (lang === 'he') return labelHe;
  const option = (kind === 'power' ? POWERS : OUTFIT).find((o) => o.labelHe === labelHe);
  return option ? optionName(option, lang) : labelHe;
}

export function colorName(color: ColorOption, lang: Lang): string {
  return lang === 'he' ? color.nameHe : capitalize(color.nameEn);
}

export function styleLabel(id: ArtStyle, lang: Lang): string {
  return lang === 'he' ? (ART_STYLES.find((s) => s.id === id)?.labelHe ?? id) : STYLE_EN[id].label;
}

export function styleHint(id: ArtStyle, lang: Lang): string {
  return lang === 'he' ? (ART_STYLES.find((s) => s.id === id)?.hintHe ?? '') : STYLE_EN[id].hint;
}

/** One personality phrase ("אמיץ מאוד 🦁"); the child's own words stay as they were written. */
export function personalityName(phrase: string, lang: Lang): string {
  return lang === 'he' ? phrase : (PERSONALITY_EN[phrase] ?? phrase);
}

/** The hero's whole personality ("a, b, c" – the creator joins the chosen phrases with ", "). */
export function personalityText(personality: string, lang: Lang): string {
  if (lang === 'he') return personality;
  return personality
    .split(', ')
    .map((p) => personalityName(p.trim(), lang))
    .join(', ');
}

export function villainName(idea: string, lang: Lang): string {
  return lang === 'he' ? idea : (VILLAIN_EN[idea] ?? idea);
}

export function arenaLabel(arena: ArenaOption, lang: Lang): string {
  return lang === 'he' ? arena.labelHe : (ARENA_EN[arena.id] ?? arena.labelHe);
}

export function toneLabel(id: StoryTone, lang: Lang): string {
  return lang === 'he' ? (STORY_TONES.find((t) => t.id === id)?.labelHe ?? id) : TONE_EN[id];
}

export function loadingMessages(he: readonly string[], kind: 'hero' | 'story', lang: Lang): readonly string[] {
  if (lang === 'he') return he;
  return kind === 'hero' ? LOADING_EN : STORY_LOADING_EN;
}

/** For the test: every built-in item that needs a hand-written English name has one. */
export const ENGLISH_COVERAGE = {
  animals: () => ANIMALS.every((a) => animalName(a, 'en') !== a.nameHe),
  powers: () => POWERS.every((p) => POWER_EN[p.id] !== undefined),
  outfit: () => OUTFIT.every((o) => OUTFIT_EN[o.id] !== undefined),
  arenas: () => ARENAS.every((a) => ARENA_EN[a.id] !== undefined),
  villains: () => VILLAIN_IDEAS.every((v) => VILLAIN_EN[v] !== undefined),
};
export const PERSONALITY_EN_KEYS = Object.keys(PERSONALITY_EN);
