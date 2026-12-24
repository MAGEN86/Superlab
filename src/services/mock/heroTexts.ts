import type { Lang } from '../../i18n';
import { animalName, heroItemName, personalityText } from '../../i18n/options';
import type { AnimalChoice, HeroDraft, PowerStats, StarRating } from '../../types/hero';
import { createRng, pick, randomInt } from '../random';
import { definiteAnimal, inGender, isFeminineAnimal } from './hebrewNames';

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
 * gibberish), plus a title, a cool element word, a grand nickname, a "keeper of …" role or a gadget-style suffix.
 * The chosen powers flavor most names (flying → "שמיים", ice → "הקפוא"…). Seeded, so each tap gives a new idea.
 * Hebrew words agree with the animal's gender (hebrewNames.ts: "הדבורה האדירה"), and tap after tap the leading animal
 * and the pattern change.
 */
interface NameWords {
  title: string;
  nick: string;
  el: string;
  role: string;
  suffix: string;
}
/** x = the leading animal, pair = "אריה-נשר". Words already agree with the noun they describe. */
interface NameParts extends NameWords {
  x: string;
  /** "האריה" / "דוב הקוטב" */
  theX: string;
  pair: string;
}
interface NamePattern {
  /** hyphen = glues a word to x (not for "דוב קוטב"), pair = both animals, the = needs "the x". */
  needs?: 'hyphen' | 'pair' | 'the';
  make: (p: NameParts) => string;
}

const TITLES = [
  'קפטן', 'סופר', 'דוקטור', 'פרופסור', 'סוכן', 'מאסטר', 'אלוף', 'גנרל', 'נינג׳ה', 'לורד', 'מגה', 'טורבו',
  'אדמירל', 'בלש', 'ברון', 'קומנדר', 'שריף', 'טייס', 'קוסם', 'רב-חובל', 'הייפר', 'אולטרה',
];
const NICKNAMES = [
  'המופלא', 'הבלתי-נעצר', 'הזוהר', 'האגדי', 'הקסום', 'המבריק', 'האמיץ', 'הסודי', 'הנוצץ', 'הענק', 'המהיר', 'הבלתי-נראה',
  'המסתורי', 'הנועז', 'הזריז', 'השובב', 'הבלתי-מנוצח', 'העליז', 'הקוסמי', 'החכם', 'האדיר', 'המסנוור', 'הנודד', 'הפלאי',
];
const ELEMENTS = [
  'ברק', 'רעם', 'סערה', 'להבה', 'כוכב', 'קרח', 'צל', 'לייזר', 'טורנדו', 'גלקסיה', 'שביט', 'ניאון', 'קשת', 'הוריקן', 'רוח', 'אש',
  'מטאור', 'ירח', 'שמש', 'פלזמה', 'קריסטל', 'יהלום', 'ערפל', 'גל', 'אורורה', 'זוהר', 'חלל', 'ענן',
];
/** "אריה, רוכב הסערה" – each role + "ה" + an element word. */
const ROLES = ['שומר', 'אדון', 'רוכב', 'אביר', 'מלך', 'נסיך', 'מגן', 'שליט'];
const SUFFIXES = ['3000', 'X', 'מקס', 'פרו', '2.0', 'טורבו'];

const NAME_PATTERNS: NamePattern[] = [
  { make: (p) => `${p.title} ${p.x}` },
  { needs: 'the', make: (p) => `${p.theX} ${p.nick}` },
  { make: (p) => `${p.x}, ${p.role} ה${p.el}` },
  { make: (p) => `${p.x} מארץ ה${p.el}` },
  { make: (p) => `${p.title} ${p.x} ${p.suffix}` },
  { needs: 'hyphen', make: (p) => `${p.x}-${p.el}` },
  { needs: 'hyphen', make: (p) => `${p.title} ${p.x}-${p.el}` },
  { needs: 'hyphen', make: (p) => `${p.x}-${p.el} ${p.nick}` },
  { needs: 'hyphen', make: (p) => `${p.x}-${p.el} ${p.suffix}` },
  { needs: 'pair', make: (p) => `${p.pair} ${p.nick}` },
  { needs: 'pair', make: (p) => `${p.title} ${p.pair}` },
];

const TITLES_EN = [
  'Captain', 'Super', 'Doctor', 'Professor', 'Agent', 'Master', 'Champion', 'General', 'Ninja', 'Lord', 'Mega', 'Turbo',
  'Admiral', 'Detective', 'Baron', 'Commander', 'Sheriff', 'Pilot', 'Wizard', 'Skipper', 'Hyper', 'Ultra',
];
const NICKNAMES_EN = [
  'the Amazing', 'the Unstoppable', 'the Glowing', 'the Legendary', 'the Magical', 'the Brilliant', 'the Brave', 'the Secret',
  'the Sparkling', 'the Giant', 'the Speedy', 'the Invisible', 'the Mysterious', 'the Daring', 'the Swift', 'the Mischievous',
  'the Unbeatable', 'the Jolly', 'the Cosmic', 'the Wise', 'the Mighty', 'the Dazzling', 'the Wandering', 'the Marvelous',
];
const ELEMENTS_EN = [
  'Lightning', 'Thunder', 'Storm', 'Flame', 'Star', 'Ice', 'Shadow', 'Laser', 'Tornado', 'Galaxy', 'Comet', 'Neon', 'Rainbow',
  'Hurricane', 'Wind', 'Fire', 'Meteor', 'Moon', 'Sun', 'Plasma', 'Crystal', 'Diamond', 'Mist', 'Wave', 'Aurora', 'Glow',
  'Space', 'Cloud',
];
const ROLES_EN = ['Guardian', 'Lord', 'Rider', 'Knight', 'King', 'Prince', 'Protector', 'Ruler'];
const SUFFIXES_EN = ['3000', 'X', 'Max', 'Pro', '2.0', 'Turbo'];

const NAME_PATTERNS_EN: NamePattern[] = [
  { make: (p) => `${p.title} ${p.x}` },
  { make: (p) => `${p.x} ${p.nick}` },
  { make: (p) => `${p.x}, ${p.role} of the ${p.el}` },
  { make: (p) => `${p.el} ${p.x}` },
  { make: (p) => `${p.title} ${p.x} ${p.suffix}` },
  { needs: 'hyphen', make: (p) => `${p.x}-${p.el}` },
  { make: (p) => `${p.title} ${p.el} ${p.x}` },
  { make: (p) => `${p.el} ${p.x} ${p.nick}` },
  { needs: 'hyphen', make: (p) => `${p.el}-${p.x} ${p.suffix}` },
  { needs: 'pair', make: (p) => `${p.pair} ${p.nick}` },
  { needs: 'pair', make: (p) => `${p.title} ${p.pair}` },
];

/** Words that fit a chosen power (keyed by the power's Hebrew label, as the draft stores it): element words + nicknames. */
interface PowerTheme {
  el: string[];
  nick: string[];
  elEn: string[];
  nickEn: string[];
}
export const POWER_NAME_THEMES: Record<string, PowerTheme> = {
  'תעופה': { el: ['שמיים', 'ענן', 'רוח'], nick: ['המעופף', 'השמימי'], elEn: ['Sky', 'Cloud', 'Wind'], nickEn: ['the Soaring', 'the Skyborn'] },
  'לייזר מהעיניים': { el: ['לייזר', 'קרן', 'זוהר'], nick: ['המסנוור', 'הזוהר'], elEn: ['Laser', 'Beam', 'Glow'], nickEn: ['the Dazzling', 'the Laser-Eyed'] },
  'סופר חוזק': { el: ['פלדה', 'סלע', 'רעם'], nick: ['החזק', 'האדיר'], elEn: ['Steel', 'Boulder', 'Thunder'], nickEn: ['the Mighty', 'the Strong'] },
  'בלתי נראה': { el: ['צל', 'ערפל', 'לילה'], nick: ['הבלתי-נראה', 'השקוף'], elEn: ['Shadow', 'Mist', 'Night'], nickEn: ['the Invisible', 'the Unseen'] },
  'שליטה באש ומים': { el: ['להבה', 'גל', 'גייזר'], nick: ['הלוהט', 'הסוער'], elEn: ['Flame', 'Wave', 'Geyser'], nickEn: ['the Blazing', 'the Splashy'] },
  'מהירות על': { el: ['ברק', 'טורבו', 'שביט'], nick: ['המהיר', 'הזריז'], elEn: ['Lightning', 'Turbo', 'Comet'], nickEn: ['the Speedy', 'the Swift'] },
  'ריקוד מהפנט': { el: ['דיסקו', 'קצב', 'סחרור'], nick: ['הרוקד', 'המהפנט'], elEn: ['Disco', 'Groove', 'Spin'], nickEn: ['the Dancing', 'the Hypnotic'] },
  'קרח ושלג': { el: ['קרח', 'שלג', 'קרחון'], nick: ['הקפוא', 'הצונן'], elEn: ['Frost', 'Snow', 'Glacier'], nickEn: ['the Frosty', 'the Icy'] },
  'שיגור': { el: ['פורטל', 'הבזק', 'שיגור'], nick: ['המשתגר', 'הנעלם'], elEn: ['Portal', 'Warp', 'Flash'], nickEn: ['the Vanishing', 'the Warping'] },
  'מגן כוח': { el: ['מגן', 'בועה', 'מבצר'], nick: ['הבלתי-חדיר', 'המגונן'], elEn: ['Shield', 'Bubble', 'Fortress'], nickEn: ['the Unbreakable', 'the Protector'] },
  'גדל וקטן': { el: ['ענק', 'מיקרו'], nick: ['הענק', 'הזעיר'], elEn: ['Giant', 'Micro'], nickEn: ['the Giant', 'the Tiny'] },
  'מדבר עם חיות': { el: ['ג׳ונגל', 'יער', 'להקה'], nick: ['הלוחש לחיות', 'החברותי'], elEn: ['Jungle', 'Forest', 'Pack'], nickEn: ['the Animal Whisperer', 'the Friendly'] },
  'קפיצת על': { el: ['קפיץ', 'רקטה', 'זינוק'], nick: ['הקופץ', 'המזנק'], elEn: ['Spring', 'Rocket', 'Leap'], nickEn: ['the Bouncy', 'the High-Jumper'] },
  'פרחים וצמחים': { el: ['פרח', 'ניצן', 'גן'], nick: ['הפורח', 'הירוק'], elEn: ['Blossom', 'Vine', 'Garden'], nickEn: ['the Blooming', 'the Green'] },
  'שליטה במזג האוויר': { el: ['קשת', 'סערה', 'רוח'], nick: ['הסוער', 'הצבעוני'], elEn: ['Rainbow', 'Storm', 'Breeze'], nickEn: ['the Stormy', 'the Colorful'] },
  'גוף גמיש': { el: ['גומי', 'קפיץ'], nick: ['הגמיש', 'המתמתח'], elEn: ['Rubber', 'Elastic'], nickEn: ['the Stretchy', 'the Bendy'] },
  'ריפוי': { el: ['לב', 'נצנוץ', 'ריפוי'], nick: ['הטוב', 'המרפא'], elEn: ['Heart', 'Sparkle', 'Healing'], nickEn: ['the Kind', 'the Healer'] },
  'כוח מגנט': { el: ['מגנט', 'קוטב', 'מתכת'], nick: ['המושך', 'המגנטי'], elEn: ['Magnet', 'Pole', 'Metal'], nickEn: ['the Magnetic', 'the Polar'] },
  'שירת קסם': { el: ['מנגינה', 'שיר', 'הד'], nick: ['המזמר', 'המנגן'], elEn: ['Melody', 'Song', 'Echo'], nickEn: ['the Singing', 'the Melodic'] },
};

/** How often a name takes its element word / nickname from the chosen powers (when there are any it knows). */
const POWER_THEME_SHARE = 0.6;

const animalNames = (animals: [AnimalChoice, AnimalChoice], lang: Lang) =>
  animals.map((x) => animalName(x, lang).trim() || (lang === 'en' ? 'Hero' : 'גיבור')) as [string, string];

/** The longest hero name the name box takes – suggestions stay within it too, so they can still be edited. */
export const MAX_HERO_NAME = 24;

/** "טורבו דוב טורבו", "ענק הענק" – the same word twice in one name. */
function repeatsWord(name: string, lang: Lang): boolean {
  const words = name.toLowerCase().split(/[\s,-]+/).map((w) => (lang === 'he' && w.length > 3 ? w.replace(/^ה/, '') : w));
  return new Set(words).size < words.length;
}

/**
 * The name of tap number `attempt` (0 = the first). The taps before it are walked through again, so a name never
 * comes back, the two animals take turns leading and a pattern never comes twice in a row.
 */
export function suggestName(
  animals: [AnimalChoice, AnimalChoice],
  seed: number,
  attempt: number,
  lang: Lang = 'he',
  powers: readonly string[] = [],
): string {
  const rng = createRng(seed);
  for (let i = 0; i < 4; i++) rng();
  const names = animalNames(animals, lang);
  const en = lang === 'en';
  const feminine = animals.map((x) => !en && isFeminineAnimal(x));
  const patterns = en ? NAME_PATTERNS_EN : NAME_PATTERNS;
  const themes = powers.map((p) => POWER_NAME_THEMES[p]).filter((theme): theme is PowerTheme => Boolean(theme));

  const pairFits = !names.some((name) => /\s/.test(name));
  const fits = (pattern: NamePattern, x: string) => {
    if (pattern.needs === 'hyphen') return !/\s/.test(x);
    if (pattern.needs === 'pair') return pairFits;
    return pattern.needs !== 'the' || definiteAnimal(x) !== null;
  };

  const oneName = (pattern: NamePattern, lead: number) => {
    let el = pick(rng, en ? ELEMENTS_EN : ELEMENTS);
    let nick = pick(rng, en ? NICKNAMES_EN : NICKNAMES);
    if (themes.length > 0) {
      const theme = pick(rng, themes);
      if (rng() < POWER_THEME_SHARE) el = pick(rng, en ? theme.elEn : theme.el);
      if (rng() < POWER_THEME_SHARE) nick = pick(rng, en ? theme.nickEn : theme.nick);
    }
    // "דבורה-אריה המופלאה": in a pair the words follow the first animal.
    const fem = feminine[pattern.needs === 'pair' ? 0 : lead];
    return pattern.make({
      x: names[lead],
      theX: definiteAnimal(names[lead]) ?? names[lead],
      pair: names.join('-'),
      title: inGender(pick(rng, en ? TITLES_EN : TITLES), fem),
      nick: inGender(nick, fem),
      el,
      role: inGender(pick(rng, en ? ROLES_EN : ROLES), fem),
      suffix: pick(rng, en ? SUFFIXES_EN : SUFFIXES),
    });
  };

  const seen = new Set<string>();
  const used = patterns.map(() => 0);
  const firstLead = rng() < 0.5 ? 0 : 1;
  let last = -1;

  const nextName = (lead: number): string => {
    // The least used patterns first, in a random order.
    const order = patterns
      .map((pattern, i) => ({ pattern, i, rank: used[i] + rng() }))
      .filter(({ pattern, i }) => i !== last && fits(pattern, names[lead]))
      .sort((p, q) => p.rank - q.rank);
    let shortest = '';
    for (const { pattern, i } of order) {
      // Long animal names (Crocodile) can make a long hero name: other words, then another pattern.
      for (let tries = 0; tries < 12; tries++) {
        const name = oneName(pattern, lead);
        if (name.length <= MAX_HERO_NAME && !seen.has(name) && !repeatsWord(name, lang)) {
          used[i]++;
          last = i;
          return name;
        }
        if (!shortest || name.length < shortest.length) shortest = name;
      }
    }
    return shortest;
  };

  let name = '';
  for (let tap = 0; tap <= attempt; tap++) {
    name = nextName((firstLead + tap) % 2);
    seen.add(name);
  }
  return name;
}

/** Used when the child left the name empty: plain and clear, e.g. "תוכי-צבי" / "Parrot-Deer". */
export function defaultHeroName(animals: [AnimalChoice, AnimalChoice], lang: Lang = 'he'): string {
  const [a, b] = animalNames(animals, lang);
  return `${a}-${b}`;
}
