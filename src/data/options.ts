import type { AnimalChoice, ArtStyle, FusionLayout } from '../types/hero';

/** Preset animals for the carousel. `nameEn` feeds the English CharacterBible. */
export const ANIMALS: readonly Required<AnimalChoice>[] = [
  { id: 'lion', nameHe: 'אריה', nameEn: 'lion', emoji: '🦁' },
  { id: 'eagle', nameHe: 'נשר', nameEn: 'eagle', emoji: '🦅' },
  { id: 'parrot', nameHe: 'תוכי', nameEn: 'parrot', emoji: '🦜' },
  { id: 'deer', nameHe: 'אייל', nameEn: 'deer', emoji: '🦌' },
  { id: 'rabbit', nameHe: 'ארנב', nameEn: 'rabbit', emoji: '🐰' },
  { id: 'horse', nameHe: 'סוס', nameEn: 'horse', emoji: '🐴' },
  { id: 'octopus', nameHe: 'תמנון', nameEn: 'octopus', emoji: '🐙' },
  { id: 'shark', nameHe: 'כריש', nameEn: 'shark', emoji: '🦈' },
  { id: 'turtle', nameHe: 'צב', nameEn: 'turtle', emoji: '🐢' },
  { id: 'kangaroo', nameHe: 'קנגורו', nameEn: 'kangaroo', emoji: '🦘' },
  { id: 'dragon', nameHe: 'דרקון', nameEn: 'dragon', emoji: '🐉' },
  { id: 'crocodile', nameHe: 'תנין', nameEn: 'crocodile', emoji: '🐊' },
  { id: 'elephant', nameHe: 'פיל', nameEn: 'elephant', emoji: '🐘' },
  { id: 'giraffe', nameHe: "ג'ירפה", nameEn: 'giraffe', emoji: '🦒' },
  { id: 'tiger', nameHe: 'נמר', nameEn: 'tiger', emoji: '🐯' },
  { id: 'wolf', nameHe: 'זאב', nameEn: 'wolf', emoji: '🐺' },
  { id: 'panda', nameHe: 'פנדה', nameEn: 'panda', emoji: '🐼' },
  { id: 'owl', nameHe: 'ינשוף', nameEn: 'owl', emoji: '🦉' },
  { id: 'dolphin', nameHe: 'דולפין', nameEn: 'dolphin', emoji: '🐬' },
  { id: 'monkey', nameHe: 'קוף', nameEn: 'monkey', emoji: '🐵' },
  { id: 'penguin', nameHe: 'פינגווין', nameEn: 'penguin', emoji: '🐧' },
  { id: 'bee', nameHe: 'דבורה', nameEn: 'bee', emoji: '🐝' },
  { id: 'cat', nameHe: 'חתול', nameEn: 'cat', emoji: '🐱' },
  { id: 'unicorn', nameHe: 'חד-קרן', nameEn: 'unicorn', emoji: '🦄' },
  { id: 'bear', nameHe: 'דוב', nameEn: 'bear', emoji: '🐻' },
  { id: 'fox', nameHe: 'שועל', nameEn: 'fox', emoji: '🦊' },
  { id: 'dog', nameHe: 'כלב', nameEn: 'dog', emoji: '🐶' },
  { id: 'koala', nameHe: 'קואלה', nameEn: 'koala', emoji: '🐨' },
  { id: 'frog', nameHe: 'צפרדע', nameEn: 'frog', emoji: '🐸' },
  { id: 'butterfly', nameHe: 'פרפר', nameEn: 'butterfly', emoji: '🦋' },
  { id: 'bat', nameHe: 'עטלף', nameEn: 'bat', emoji: '🦇' },
  { id: 'flamingo', nameHe: 'פלמינגו', nameEn: 'flamingo', emoji: '🦩' },
  { id: 'peacock', nameHe: 'טווס', nameEn: 'peacock', emoji: '🦚' },
  { id: 'hedgehog', nameHe: 'קיפוד', nameEn: 'hedgehog', emoji: '🦔' },
  { id: 'zebra', nameHe: 'זברה', nameEn: 'zebra', emoji: '🦓' },
  { id: 'rhino', nameHe: 'קרנף', nameEn: 'rhinoceros', emoji: '🦏' },
  { id: 'hippo', nameHe: 'היפופוטם', nameEn: 'hippo', emoji: '🦛' },
  { id: 'whale', nameHe: 'לווייתן', nameEn: 'whale', emoji: '🐳' },
  { id: 'sloth', nameHe: 'עצלן', nameEn: 'sloth', emoji: '🦥' },
  { id: 'dinosaur', nameHe: 'דינוזאור', nameEn: 'T-rex dinosaur', emoji: '🦖' },
  { id: 'ladybug', nameHe: 'פרת משה רבנו', nameEn: 'ladybug', emoji: '🐞' },
  { id: 'raccoon', nameHe: 'רקון', nameEn: 'raccoon', emoji: '🦝' },
  { id: 'squirrel', nameHe: 'סנאי', nameEn: 'squirrel', emoji: '🐿️' },
  { id: 'crab', nameHe: 'סרטן', nameEn: 'crab', emoji: '🦀' },
  { id: 'cow', nameHe: 'פרה', nameEn: 'cow', emoji: '🐮' },
  { id: 'pig', nameHe: 'חזיר', nameEn: 'pig', emoji: '🐷' },
  { id: 'sheep', nameHe: 'כבשה', nameEn: 'sheep', emoji: '🐑' },
  { id: 'rooster', nameHe: 'תרנגול', nameEn: 'rooster', emoji: '🐓' },
  { id: 'duck', nameHe: 'ברווז', nameEn: 'duck', emoji: '🦆' },
  { id: 'swan', nameHe: 'ברבור', nameEn: 'swan', emoji: '🦢' },
  { id: 'mouse', nameHe: 'עכבר', nameEn: 'mouse', emoji: '🐭' },
  { id: 'hamster', nameHe: 'אוגר', nameEn: 'hamster', emoji: '🐹' },
  { id: 'gorilla', nameHe: 'גורילה', nameEn: 'gorilla', emoji: '🦍' },
  { id: 'camel', nameHe: 'גמל', nameEn: 'camel', emoji: '🐫' },
  { id: 'llama', nameHe: 'לאמה', nameEn: 'llama', emoji: '🦙' },
  { id: 'seal', nameHe: 'כלב ים', nameEn: 'seal', emoji: '🦭' },
  { id: 'otter', nameHe: 'לוטרה', nameEn: 'otter', emoji: '🦦' },
  { id: 'beaver', nameHe: 'בונה', nameEn: 'beaver', emoji: '🦫' },
  { id: 'snail', nameHe: 'חילזון', nameEn: 'snail', emoji: '🐌' },
  { id: 'lizard', nameHe: 'לטאה', nameEn: 'lizard', emoji: '🦎' },
  { id: 'jellyfish', nameHe: 'מדוזה', nameEn: 'jellyfish', emoji: '🪼' },
  { id: 'squid', nameHe: 'דיונון', nameEn: 'squid', emoji: '🦑' },
  { id: 'mammoth', nameHe: 'ממותה', nameEn: 'woolly mammoth', emoji: '🦣' },
  { id: 'polar-bear', nameHe: 'דוב קוטב', nameEn: 'polar bear', emoji: '🐻‍❄️' },
  { id: 'moose', nameHe: 'אייל קורא', nameEn: 'moose', emoji: '🫎' },
  { id: 'cheetah', nameHe: 'ברדלס', nameEn: 'cheetah', emoji: '🐆' },
  { id: 'brontosaurus', nameHe: 'ברונטוזאורוס', nameEn: 'long-necked brontosaurus dinosaur', emoji: '🦕' },
];

export interface LabeledOption {
  id: string;
  labelHe: string;
  labelEn: string;
  emoji: string;
}

export const POWERS: readonly LabeledOption[] = [
  { id: 'flight', labelHe: 'תעופה', labelEn: 'flying', emoji: '🕊️' },
  { id: 'laser-eyes', labelHe: 'לייזר מהעיניים', labelEn: 'glowing laser-beam eyes', emoji: '👀' },
  { id: 'super-strength', labelHe: 'סופר חוזק', labelEn: 'super strength', emoji: '💪' },
  { id: 'invisible', labelHe: 'בלתי נראה', labelEn: 'turning invisible', emoji: '👻' },
  { id: 'fire-water', labelHe: 'שליטה באש ומים', labelEn: 'swirling fire and water magic', emoji: '🔥' },
  { id: 'super-speed', labelHe: 'מהירות על', labelEn: 'super speed with lightning trails', emoji: '⚡' },
  { id: 'hypno-dance', labelHe: 'ריקוד מהפנט', labelEn: 'a hypnotizing magic dance', emoji: '🕺' },
  { id: 'ice', labelHe: 'קרח ושלג', labelEn: 'sparkly ice and snow magic', emoji: '❄️' },
  { id: 'teleport', labelHe: 'שיגור', labelEn: 'teleporting with a pop of sparkles', emoji: '🌀' },
  { id: 'shield', labelHe: 'מגן כוח', labelEn: 'a glowing bubble force shield', emoji: '🫧' },
  { id: 'grow-shrink', labelHe: 'גדל וקטן', labelEn: 'growing giant or shrinking tiny', emoji: '🔍' },
  { id: 'animal-talk', labelHe: 'מדבר עם חיות', labelEn: 'talking with all animals', emoji: '🗣️' },
  { id: 'super-jump', labelHe: 'קפיצת על', labelEn: 'super jumps high over buildings', emoji: '🚀' },
  { id: 'plants', labelHe: 'פרחים וצמחים', labelEn: 'making flowers and vines grow by magic', emoji: '🌸' },
  { id: 'weather', labelHe: 'שליטה במזג האוויר', labelEn: 'controlling rainbows, wind and gentle rain', emoji: '🌈' },
  { id: 'stretch', labelHe: 'גוף גמיש', labelEn: 'super stretchy rubbery arms and legs', emoji: '🤸' },
  { id: 'healing', labelHe: 'ריפוי', labelEn: 'healing sparkles that make everyone feel better', emoji: '💖' },
  { id: 'magnet', labelHe: 'כוח מגנט', labelEn: 'a powerful friendly magnet power', emoji: '🧲' },
  { id: 'magic-song', labelHe: 'שירת קסם', labelEn: 'magic singing that fills the air with glowing music notes', emoji: '🎵' },
];

/** What the hero wears. */
export const WEAR: readonly LabeledOption[] = [
  { id: 'cape', labelHe: 'גלימה', labelEn: 'a flowing superhero cape', emoji: '🦸' },
  { id: 'mask', labelHe: 'מסכה', labelEn: 'a hero eye mask', emoji: '🎭' },
  { id: 'armor', labelHe: 'שריון', labelEn: 'shiny lightweight armor', emoji: '🦾' },
  { id: 'goggles', labelHe: 'משקפי טייס', labelEn: 'glowing pilot / night-vision goggles', emoji: '🥽' },
  { id: 'belt', labelHe: 'חגורה עם סמל', labelEn: 'a hero belt with an emblem buckle', emoji: '🎖️' },
  { id: 'helmet', labelHe: 'קסדה', labelEn: 'a shiny hero helmet', emoji: '🪖' },
  { id: 'crown', labelHe: 'כתר', labelEn: 'a small golden crown', emoji: '👑' },
  { id: 'wizard-hat', labelHe: 'כובע קוסם', labelEn: 'a starry wizard hat', emoji: '🎩' },
  { id: 'power-gloves', labelHe: 'כפפות כוח', labelEn: 'glowing power gloves', emoji: '🧤' },
  { id: 'jump-boots', labelHe: 'מגפי קפיצה', labelEn: 'bouncy spring boots', emoji: '👢' },
  { id: 'sneakers', labelHe: 'נעלי ריצה', labelEn: 'lightning-fast sneakers', emoji: '👟' },
  { id: 'scarf', labelHe: 'צעיף מתנופף', labelEn: 'a long flowing scarf', emoji: '🧣' },
  { id: 'ninja', labelHe: "חליפת נינג'ה", labelEn: 'a sleek ninja suit', emoji: '🥷' },
  { id: 'space-suit', labelHe: 'חליפת חלל', labelEn: 'a shiny space suit', emoji: '🧑‍🚀' },
  { id: 'sunglasses', labelHe: 'משקפי שמש', labelEn: 'cool sunglasses', emoji: '🕶️' },
  { id: 'robot-wings', labelHe: 'כנפיים מכניות', labelEn: 'mechanical robot wings', emoji: '🪽' },
];

/** Hero weapons & gadgets – always toy-like / magical and glowing (light action, see CLAUDE.md). */
export const GEAR: readonly LabeledOption[] = [
  { id: 'magic-sword', labelHe: 'חרב קסומה', labelEn: 'a glowing magic sword', emoji: '🗡️' },
  { id: 'club', labelHe: 'נבוט', labelEn: 'a chunky cartoon wooden club', emoji: '🪵' },
  { id: 'shield', labelHe: 'מגן', labelEn: 'a round hero shield with an emblem', emoji: '🛡️' },
  { id: 'wand', labelHe: 'שרביט קסמים', labelEn: 'a sparkling magic wand', emoji: '🪄' },
  { id: 'bow', labelHe: 'קשת זוהרת', labelEn: 'a glowing toy bow with soft star arrows', emoji: '🏹' },
  { id: 'hammer', labelHe: 'פטיש ענק', labelEn: 'a giant cartoon hammer', emoji: '🔨' },
  { id: 'trident', labelHe: 'קלשון ים', labelEn: 'a glowing ocean trident', emoji: '🔱' },
  { id: 'boomerang', labelHe: 'בומרנג', labelEn: 'a colorful boomerang', emoji: '🪃' },
  { id: 'lasso', labelHe: 'חבל קסם', labelEn: 'a glowing magic lasso rope', emoji: '🪢' },
  { id: 'bubble-blaster', labelHe: 'מפזר בועות', labelEn: 'a toy bubble blaster', emoji: '🫧' },
  { id: 'yoyo', labelHe: 'יו-יו ענק', labelEn: 'a giant glowing yo-yo', emoji: '🪀' },
  { id: 'jetpack', labelHe: 'תרמיל סילון', labelEn: 'a rocket jetpack', emoji: '🚀' },
  { id: 'gadget-watch', labelHe: "שעון גאדג'טים", labelEn: 'a gadget watch with a hologram screen', emoji: '⌚' },
  { id: 'magic-book', labelHe: 'ספר לחשים', labelEn: 'a glowing spell book', emoji: '📖' },
];

/** All outfit items (wear + gear) – the hero keeps them in one `outfit` list. */
export const OUTFIT: readonly LabeledOption[] = [...WEAR, ...GEAR];

export interface ColorOption {
  hex: string;
  nameHe: string;
  nameEn: string;
}

export const COLORS: readonly ColorOption[] = [
  { hex: '#ef4444', nameHe: 'אדום', nameEn: 'red' },
  { hex: '#f97316', nameHe: 'כתום', nameEn: 'orange' },
  { hex: '#facc15', nameHe: 'צהוב', nameEn: 'golden yellow' },
  { hex: '#22c55e', nameHe: 'ירוק', nameEn: 'green' },
  { hex: '#38bdf8', nameHe: 'תכלת', nameEn: 'sky blue' },
  { hex: '#2563eb', nameHe: 'כחול', nameEn: 'royal blue' },
  { hex: '#7c3aed', nameHe: 'סגול', nameEn: 'purple' },
  { hex: '#ec4899', nameHe: 'ורוד', nameEn: 'pink' },
  { hex: '#1f2937', nameHe: 'שחור', nameEn: 'black' },
  { hex: '#e5e7eb', nameHe: 'כסוף', nameEn: 'silver' },
];

export const MAX_COLORS = 3;

/**
 * Every art style, in tile order – the first one (גיבור על) is also the new hero's default style. A `retired` style
 * (צבעי מים, replaced by בובת פרווה – Dec 2026) is kept for old heroes' names but left out of the picker (PICKER_STYLES).
 */
export const ART_STYLES: readonly { id: ArtStyle; labelHe: string; emoji: string; hintHe: string; retired?: boolean }[] = [
  { id: 'epic', labelHe: 'גיבור על', emoji: '⚡', hintHe: 'כמו בסרט גיבורים' },
  { id: 'comic', labelHe: 'קומיקס', emoji: '🎨', hintHe: 'צבעוני ומצויר' },
  { id: 'pixar', labelHe: 'סרט מצויר', emoji: '🎬', hintHe: 'תלת-ממד כמו בסרט' },
  { id: 'anime', labelHe: 'יפני', emoji: '🌸', hintHe: 'עיניים גדולות ונוצצות' },
  { id: 'plush', labelHe: 'בובת פרווה', emoji: '🧸', hintHe: 'רכה ונעימה לחיבוק' },
  { id: 'clay', labelHe: 'פלסטלינה', emoji: '🧱', hintHe: 'מפוסל מפלסטלינה' },
  { id: 'pixel', labelHe: 'משחק מחשב', emoji: '👾', hintHe: 'פיקסלים ישנים' },
  { id: 'crayon', labelHe: 'צבעי עפרון', emoji: '🖍️', hintHe: 'כאילו ציירתי בעצמי' },
  { id: 'watercolor', labelHe: 'צבעי מים', emoji: '🖌️', hintHe: 'כמו בספר ילדים', retired: true },
];

/** The creator's style tiles (every style that is not retired). */
export const PICKER_STYLES = ART_STYLES.filter((s) => !s.retired);

export const FUSION_LAYOUTS: readonly { id: FusionLayout; emoji: string }[] = [
  { id: 'top-bottom', emoji: '⬆️' },
  { id: 'bottom-top', emoji: '⬇️' },
  { id: 'free', emoji: '🌀' },
];

export const PERSONALITY_IDEAS = [
  'אוהב לרקוד 💃',
  'קצת שובב 😜',
  'אמיץ מאוד 🦁',
  'מצחיק את כולם 🤣',
  'חכם וסקרן 🤓',
  'חברותי ונדיב 🤗',
  'ביישן אבל אמיץ 🙈',
  'אוהב ממתקים 🍭',
  'תמיד רעב 🍕',
  'שר כל הזמן 🎤',
  'מבולגן ומצחיק 🌪️',
  'רגוע ושקט 🧘',
  'אלוף בדיחות 🃏',
  'ממציא גאון 🔧',
  'אוהב טבע 🌳',
  'ישנוני וחמוד 😴',
  'מהיר ונמרץ ⚡',
  'מנהיג אמיתי 🏅',
];

export const LOADING_MESSAGES = [
  '🧪 מערבבים את החיות במעבדה...',
  '🧵 תופרים את הגלימה...',
  '⚡ טוענים את כוחות-העל...',
  '🎨 צובעים בצבעים הכי שמחים...',
  '🦸 מלמדים את הגיבור לעמוד בפוזה...',
];

/** Fallback emoji for free-text animals. */
export const CUSTOM_ANIMAL_EMOJI = '🐾';
