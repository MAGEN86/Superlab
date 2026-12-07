import type { Lang } from '../../i18n';
import { animalName, heroItemName, personalityText } from '../../i18n/options';
import type { AnimalChoice, HeroDraft, PowerStats, StarRating } from '../../types/hero';
import { createRng, pick, randomInt } from '../random';

/** Funny, warm Hebrew texts for Mock Mode (ages 4–9). */

const POWER_LINES: Record<string, string> = {
  'תעופה': 'עף כל כך גבוה שהציפורים מבקשות ממנו חתימה',
  'לייזר מהעיניים': 'יורה לייזר מהעיניים – אבל רק כדי לחמם פופקורן',
  'סופר חוזק': 'מרים משאית ביד אחת, ובשנייה מחזיק גלידה בלי לטפטף',
  'בלתי נראה': 'נעלם בשנייה – בעיקר כשצריך לסדר את החדר',
  'שליטה באש ומים': 'מדליק נרות יום הולדת ביד אחת ומכבה אותם ביד השנייה',
  'מהירות על': 'רץ כל כך מהר שהוא מגיע הביתה לפני שהוא יוצא',
  'ריקוד מהפנט': 'רוקד ריקוד כל כך מהפנט שאפילו הנבלים מצטרפים לרחבה',
};

const OPENERS = [
  (a: string, b: string) => `חצי ${a}, חצי ${b} – ומאה אחוז גיבור!`,
  (a: string, b: string) => `מה קורה כשמערבבים ${a} עם ${b} במעבדה? נולד גיבור-על!`,
  (a: string, b: string) => `יש לו את האומץ של ${a} ואת הסטייל של ${b}.`,
];

const CLOSERS = [
  'כשמישהו צריך עזרה – הוא כבר בדרך! 🚀',
  'הנבלים רועדים, והילדים מריעים! 🎉',
  'והכוח הכי גדול שלו? חברות אמיתית. 💛',
];

function stripEmoji(text: string): string {
  return text.replace(/\p{Extended_Pictographic}|️/gu, '').trim();
}

/* ---------- English (heroes made in the English app) ---------- */

const POWER_LINES_EN: Record<string, string> = {
  'תעופה': 'flies so high that the birds ask for an autograph',
  'לייזר מהעיניים': 'shoots lasers from the eyes – but only to make popcorn',
  'סופר חוזק': 'lifts a truck with one hand and holds an ice cream in the other without a drip',
  'בלתי נראה': 'disappears in a second – mostly when it’s time to tidy up',
  'שליטה באש ומים': 'lights birthday candles with one hand and blows them out with the other',
  'מהירות על': 'runs so fast that the hero gets home before leaving',
  'ריקוד מהפנט': 'dances such a hypnotizing dance that even the villains join in',
};

/** "a lion" / "an eagle". */
export const withArticle = (word: string): string => `${/^(?!uni)[aeiou]/i.test(word) ? 'an' : 'a'} ${word}`;

const OPENERS_EN = [
  (a: string, b: string) => `Half ${a}, half ${b} – and one hundred percent hero!`,
  (a: string, b: string) => `What happens when you mix ${withArticle(a)} and ${withArticle(b)} in the lab? A superhero is born!`,
  (a: string, b: string) => `With the courage of ${withArticle(a)} and the style of ${withArticle(b)}.`,
];

const CLOSERS_EN = [
  'When someone needs help – the hero is already on the way! 🚀',
  'The villains tremble, and the kids cheer! 🎉',
  'And the greatest power of all? True friendship. 💛',
];

function mockDescriptionEn(draft: HeroDraft, seed: number): string {
  const rng = createRng(seed);
  const [a, b] = draft.animals.map((x) => animalName(x, 'en').toLowerCase());
  const powerLines = draft.powers
    .map((p) => POWER_LINES_EN[p] ?? `can do "${heroItemName(p, 'power', 'en')}" like nobody else`)
    .slice(0, 2);
  const powerSentence = powerLines.length
    ? `${draft.name} ${powerLines.join(', and also ')}.`
    : `${draft.name} has a secret superpower that even the hero hasn’t discovered yet.`;
  const personality = draft.personality ? ` And most important – ${stripEmoji(personalityText(draft.personality, 'en')).toLowerCase()}!` : '';
  return `${pick(rng, OPENERS_EN)(a, b)} ${powerSentence}${personality} ${pick(rng, CLOSERS_EN)}`;
}

export function mockDescription(draft: HeroDraft, seed: number, lang: Lang = 'he'): string {
  if (lang === 'en') return mockDescriptionEn(draft, seed);
  const rng = createRng(seed);
  const [a, b] = draft.animals.map((x) => x.nameHe);
  const powerLines = draft.powers
    .map((p) => POWER_LINES[p] ?? `יודע לעשות "${p}" כמו שאף אחד אחר לא יודע`)
    .slice(0, 2);
  const powerSentence = powerLines.length
    ? `${draft.name} ${powerLines.join(', ובנוסף ')}.`
    : `ל${draft.name} יש כוח-על סודי שאפילו הוא עוד לא גילה.`;
  const personality = draft.personality ? ` והכי חשוב – ${stripEmoji(draft.personality)}!` : '';
  return `${pick(rng, OPENERS)(a, b)} ${powerSentence}${personality} ${pick(rng, CLOSERS)}`;
}

const clamp = (n: number): StarRating => Math.min(5, Math.max(1, n)) as StarRating;

const STRONG_ANIMALS = new Set(['lion', 'elephant', 'shark', 'crocodile', 'dragon', 'tiger', 'horse', 'kangaroo', 'bear', 'rhino', 'hippo', 'whale', 'dinosaur', 'gorilla', 'mammoth', 'polar-bear', 'moose', 'brontosaurus']);
const FAST_ANIMALS = new Set(['eagle', 'horse', 'shark', 'deer', 'rabbit', 'dolphin', 'tiger', 'kangaroo', 'bee', 'fox', 'zebra', 'squirrel', 'bat', 'butterfly', 'cheetah', 'otter', 'swan']);
const WISE_ANIMALS = new Set(['owl', 'elephant', 'dolphin', 'octopus', 'turtle', 'dragon', 'whale', 'fox', 'raccoon', 'beaver', 'squid', 'snail']);
const FUNNY_ANIMALS = new Set(['parrot', 'monkey', 'penguin', 'kangaroo', 'panda', 'rabbit', 'cat', 'dog', 'frog', 'sloth', 'hippo', 'koala', 'flamingo', 'pig', 'duck', 'llama', 'hamster', 'rooster', 'seal']);

export function mockStats(draft: HeroDraft, seed: number): PowerStats {
  const rng = createRng(seed ^ 0x9e3779b9);
  const ids = draft.animals.map((a) => a.id);
  const has = (set: Set<string>) => ids.some((id) => set.has(id));
  const text = [...draft.powers, ...draft.outfit, draft.personality ?? ''].join(' ');

  let strength = randomInt(rng, 2, 3) + (has(STRONG_ANIMALS) ? 1 : 0);
  let speed = randomInt(rng, 2, 3) + (has(FAST_ANIMALS) ? 1 : 0);
  let wisdom = randomInt(rng, 2, 3) + (has(WISE_ANIMALS) ? 1 : 0);
  let humor = randomInt(rng, 2, 3) + (has(FUNNY_ANIMALS) ? 1 : 0);

  if (/סופר חוזק|שריון|נבוט/.test(text)) strength++;
  if (/מהירות|תעופה/.test(text)) speed++;
  if (/חכם|סקרן|ינשוף/.test(text)) wisdom++;
  if (/ריקוד|שובב|מצחיק|לרקוד/.test(text)) humor++;

  return { strength: clamp(strength), speed: clamp(speed), wisdom: clamp(wisdom), humor: clamp(humor) };
}

/* ---------- Name suggestions ---------- */

const FINAL_TO_REGULAR: Record<string, string> = { 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' };
const REGULAR_TO_FINAL: Record<string, string> = { 'כ': 'ך', 'מ': 'ם', 'נ': 'ן', 'פ': 'ף', 'צ': 'ץ' };

/** Fixes Hebrew final letters: no final forms in the middle, final form at the end. */
export function fixFinalLetters(word: string): string {
  const chars = [...word];
  return chars
    .map((ch, i) => {
      const isLast = i === chars.length - 1 || chars[i + 1] === ' ' || chars[i + 1] === '-';
      if (isLast) return REGULAR_TO_FINAL[ch] ?? ch;
      return FINAL_TO_REGULAR[ch] ?? ch;
    })
    .join('');
}

/** "תוכי" + "אייל" → "תויל" style blend (first half of A + second half of B). */
export function blendNames(a: string, b: string): string {
  const cleanA = a.replace(/['"\s-]/g, '');
  const cleanB = b.replace(/['"\s-]/g, '');
  const head = [...cleanA].slice(0, Math.max(2, Math.ceil(cleanA.length / 2))).join('');
  const tail = [...cleanB].slice(Math.floor(cleanB.length / 2)).join('');
  return fixFinalLetters(head + tail);
}

/**
 * "הצע לי שם": readable, varied hero names – always with a WHOLE animal name (blended syllables looked like
 * gibberish), plus a title, a cool element word or a grand nickname. Seeded, so each tap gives a new idea.
 */
const TITLES = ['קפטן', 'סופר', 'דוקטור', 'פרופסור', 'סוכן', 'מאסטר', 'אלוף', 'גנרל', 'נינג׳ה', 'לורד', 'מגה', 'טורבו'];
const NICKNAMES = ['המופלא', 'הבלתי-נעצר', 'הזוהר', 'האגדי', 'הקסום', 'המבריק', 'האמיץ', 'הסודי', 'הנוצץ', 'הענק', 'המהיר', 'הבלתי-נראה'];
const ELEMENTS = ['ברק', 'רעם', 'סערה', 'להבה', 'כוכב', 'קרח', 'צל', 'לייזר', 'טורנדו', 'גלקסיה', 'שביט', 'ניאון', 'קשת', 'הוריקן', 'רוח', 'אש'];

const NAME_PATTERNS: ((a: string, b: string, w: { title: string; nick: string; el: string }) => string)[] = [
  (a, _b, w) => `${w.title} ${a}`,
  (_a, b, w) => `${w.title} ${b}`,
  (a, _b, w) => `ה${a} ${w.nick}`,
  (_a, b, w) => `ה${b} ${w.nick}`,
  (a, _b, w) => `${a} ה${w.el}`,
  (_a, b, w) => `${b} ה${w.el}`,
  (a, b, w) => `${a}-${b} ${w.nick}`,
  (a, _b, w) => `${w.title} ${a} ה${w.el}`,
  (_a, b, w) => `${w.title} ${b} ה${w.el}`,
  (a, _b, w) => `${a}-${w.el}`,
];

const TITLES_EN = ['Captain', 'Super', 'Doctor', 'Professor', 'Agent', 'Master', 'Champion', 'General', 'Ninja', 'Lord', 'Mega', 'Turbo'];
const NICKNAMES_EN = ['the Amazing', 'the Unstoppable', 'the Glowing', 'the Legendary', 'the Magical', 'the Brilliant', 'the Brave', 'the Secret', 'the Sparkling', 'the Giant', 'the Speedy', 'the Invisible'];
const ELEMENTS_EN = ['Lightning', 'Thunder', 'Storm', 'Flame', 'Star', 'Ice', 'Shadow', 'Laser', 'Tornado', 'Galaxy', 'Comet', 'Neon', 'Rainbow', 'Hurricane', 'Wind', 'Fire'];

const NAME_PATTERNS_EN: ((a: string, b: string, w: { title: string; nick: string; el: string }) => string)[] = [
  (a, _b, w) => `${w.title} ${a}`,
  (_a, b, w) => `${w.title} ${b}`,
  (a, _b, w) => `${a} ${w.nick}`,
  (_a, b, w) => `${b} ${w.nick}`,
  (a, _b, w) => `${w.el} ${a}`,
  (_a, b, w) => `${w.el} ${b}`,
  (a, b, w) => `${a}-${b} ${w.nick}`,
  (a, _b, w) => `${w.title} ${w.el} ${a}`,
  (_a, b, w) => `${w.title} ${w.el} ${b}`,
  (a, _b, w) => `${a}-${w.el}`,
];

const animalNames = (animals: [AnimalChoice, AnimalChoice], lang: Lang) =>
  animals.map((x) => animalName(x, lang).trim() || (lang === 'en' ? 'Hero' : 'גיבור')) as [string, string];

export function suggestName(animals: [AnimalChoice, AnimalChoice], seed: number, lang: Lang = 'he'): string {
  // Tap after tap the seeds are close together: warm the generator up so every word is a fresh, even pick.
  const rng = createRng(seed);
  for (let i = 0; i < 4; i++) rng();
  const [a, b] = animalNames(animals, lang);
  const en = lang === 'en';
  const words = { title: pick(rng, en ? TITLES_EN : TITLES), nick: pick(rng, en ? NICKNAMES_EN : NICKNAMES), el: pick(rng, en ? ELEMENTS_EN : ELEMENTS) };
  return pick(rng, en ? NAME_PATTERNS_EN : NAME_PATTERNS)(a, b, words);
}

/** Used when the child left the name empty: plain and clear, e.g. "תוכי-צבי" / "Parrot-Deer". */
export function defaultHeroName(animals: [AnimalChoice, AnimalChoice], lang: Lang = 'he'): string {
  const [a, b] = animalNames(animals, lang);
  return `${a}-${b}`;
}
