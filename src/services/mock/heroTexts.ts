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

export function mockDescription(draft: HeroDraft, seed: number): string {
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

const animalNames = (animals: [AnimalChoice, AnimalChoice]) => animals.map((x) => x.nameHe.trim() || 'גיבור') as [string, string];

export function suggestName(animals: [AnimalChoice, AnimalChoice], seed: number): string {
  // Tap after tap the seeds are close together: warm the generator up so every word is a fresh, even pick.
  const rng = createRng(seed);
  for (let i = 0; i < 4; i++) rng();
  const [a, b] = animalNames(animals);
  const words = { title: pick(rng, TITLES), nick: pick(rng, NICKNAMES), el: pick(rng, ELEMENTS) };
  return pick(rng, NAME_PATTERNS)(a, b, words);
}

/** Used when the child left the name empty: plain and clear, e.g. "תוכי-צבי". */
export function defaultHeroName(animals: [AnimalChoice, AnimalChoice]): string {
  const [a, b] = animalNames(animals);
  return `${a}-${b}`;
}
