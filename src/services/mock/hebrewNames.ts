import type { AnimalChoice } from '../../types/hero';

/** Hebrew grammar for the hero-name suggestions: is the animal's name feminine, and how "the …" is said. */

/** Built-in animals whose Hebrew name is feminine (all the others are masculine – a test guards the ה / ת endings). */
const FEMININE_ANIMALS = new Set([
  'giraffe', 'panda', 'bee', 'koala', 'frog', 'zebra', 'ladybug', 'cow', 'sheep', 'gorilla', 'llama', 'otter', 'lizard',
  'jellyfish', 'mammoth',
]);
/** Masculine although they end with ה. */
const MASCULINE_ANIMALS = new Set(['lion', 'beaver']);

export function isFeminineAnimal(animal: AnimalChoice): boolean {
  if (FEMININE_ANIMALS.has(animal.id)) return true;
  if (MASCULINE_ANIMALS.has(animal.id)) return false;
  // The child's own animals and the owner's additions: the first word's ending tells (חסידה, יונת דואר).
  return /[הת]$/.test(animal.nameHe.trim().split(/\s+/)[0] ?? '');
}

const DEFINITE: Record<string, string> = {
  'דוב קוטב': 'דוב הקוטב',
  'כלב ים': 'כלב הים',
  'אייל קורא': 'האייל הקורא',
  'פרת משה רבנו': 'פרת משה רבנו',
};

/** "האריה", "דוב הקוטב"; null = a name of several words we don't know how to say with "the". */
export function definiteAnimal(name: string): string | null {
  return DEFINITE[name] ?? (/\s/.test(name) ? null : `ה${name}`);
}

/** Feminine forms of the titles, roles and nicknames; a word that is missing here is the same for both. */
export const FEMININE_FORMS: Record<string, string> = {
  // titles
  'קפטן': 'קפטנית', 'פרופסור': 'פרופסורית', 'סוכן': 'סוכנת', 'אלוף': 'אלופה', 'גנרל': 'גנרלית', 'לורד': 'ליידי',
  'אדמירל': 'אדמירלית', 'בלש': 'בלשית', 'ברון': 'ברונית', 'קומנדר': 'קומנדרית', 'שריף': 'שריפית', 'טייס': 'טייסת',
  'קוסם': 'קוסמת', 'רב-חובל': 'רב-חובלת',
  // roles ("מלכת הקרח")
  'שומר': 'שומרת', 'אדון': 'גבירת', 'רוכב': 'רוכבת', 'אביר': 'אבירת', 'מלך': 'מלכת', 'נסיך': 'נסיכת', 'מגן': 'מגינת', 'שליט': 'שליטת',
  // nicknames
  'המופלא': 'המופלאה', 'הבלתי-נעצר': 'הבלתי-נעצרת', 'הזוהר': 'הזוהרת', 'האגדי': 'האגדית', 'הקסום': 'הקסומה', 'המבריק': 'המבריקה',
  'האמיץ': 'האמיצה', 'הסודי': 'הסודית', 'הנוצץ': 'הנוצצת', 'הענק': 'הענקית', 'המהיר': 'המהירה', 'הבלתי-נראה': 'הבלתי-נראית',
  'המסתורי': 'המסתורית', 'הנועז': 'הנועזת', 'הזריז': 'הזריזה', 'השובב': 'השובבה', 'הבלתי-מנוצח': 'הבלתי-מנוצחת', 'העליז': 'העליזה',
  'הקוסמי': 'הקוסמית', 'החכם': 'החכמה', 'האדיר': 'האדירה', 'המסנוור': 'המסנוורת', 'הנודד': 'הנודדת', 'הפלאי': 'הפלאית',
  // the powers' nicknames
  'המעופף': 'המעופפת', 'השמימי': 'השמימית', 'החזק': 'החזקה', 'השקוף': 'השקופה', 'הלוהט': 'הלוהטת', 'הסוער': 'הסוערת',
  'הרוקד': 'הרוקדת', 'המהפנט': 'המהפנטת', 'הקפוא': 'הקפואה', 'הצונן': 'הצוננת', 'המשתגר': 'המשתגרת', 'הנעלם': 'הנעלמת',
  'הבלתי-חדיר': 'הבלתי-חדירה', 'המגונן': 'המגוננת', 'הזעיר': 'הזעירה', 'הלוחש לחיות': 'הלוחשת לחיות', 'החברותי': 'החברותית',
  'הקופץ': 'הקופצת', 'המזנק': 'המזנקת', 'הפורח': 'הפורחת', 'הירוק': 'הירוקה', 'הצבעוני': 'הצבעונית', 'הגמיש': 'הגמישה',
  'המתמתח': 'המתמתחת', 'הטוב': 'הטובה', 'המרפא': 'המרפאת', 'המושך': 'המושכת', 'המגנטי': 'המגנטית', 'המזמר': 'המזמרת',
  'המנגן': 'המנגנת',
};

export const inGender = (word: string, feminine: boolean): string => (feminine ? FEMININE_FORMS[word] ?? word : word);
