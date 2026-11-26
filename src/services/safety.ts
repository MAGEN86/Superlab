/**
 * Kid-safety guardrails (ages 4–9, "light action" level – see CLAUDE.md).
 * Glowing swords / clubs / magic are fine; blood, killing, guns, bombs, horror and destruction
 * are softened into playful, slapstick versions BEFORE text reaches any model or prompt.
 */

const HEB = '֐-׿';

/** Hebrew roots → friendly replacements. Matched as whole words with an optional ו/ה/ב/ל/מ/ש/כ prefix. */
const HEBREW_SOFTEN: [string, string][] = [
  ['דם', 'נצנצים'],
  ['דימום', 'נצנצים'],
  ['להרוג', 'לנצח בדגדוגים'],
  ['הורג', 'מנצח בדגדוגים'],
  ['הרג', 'ניצח בדגדוגים'],
  ['רצח', 'משחק'],
  ['רוצח', 'שובב'],
  ['למות', 'להירדם'],
  ['מת', 'נרדם'],
  ['מוות', 'שינה מתוקה'],
  ['אקדח', 'רובה מים'],
  ['רובה', 'רובה מים'],
  ['טיל', 'בלון קונפטי'],
  ['פצצה', 'בלון קונפטי'],
  ['סכין', 'שרביט קסמים'],
  ['להשמיד', 'לבלבל'],
  ['משמיד', 'מבלבל'],
  ['הרס', 'בלגן מצחיק'],
  ['מפחיד', 'מצחיק'],
  ['מפחידה', 'מצחיקה'],
  ['אימה', 'צחוק'],
  ['זומבי', 'זומבי חמוד'],
  ['שד', 'שדון חמוד'],
  ['רעל', 'מיץ חמוץ'],
  ['פצוע', 'מבולבל'],
];

/** English words → friendly replacements (case-insensitive whole words). */
const ENGLISH_SOFTEN: [RegExp, string][] = [
  [/\bblood(y)?\b/gi, 'glitter'],
  [/\bgore\b/gi, 'confetti'],
  [/\b(kill(s|ed|ing)?|murder(s|ed|ing)?)\b/gi, 'defeat with tickles'],
  [/\b(dead|death|die(s|d)?)\b/gi, 'sleepy'],
  [/\b(guns?|rifles?|pistols?)\b/gi, 'water blaster'],
  [/\b(bombs?|missiles?|grenades?)\b/gi, 'confetti balloon'],
  [/\b(knife|knives)\b/gi, 'magic wand'],
  [/\bweapons?\b/gi, 'silly foam gadget'],
  [/\b(destroy(s|ed|ing)?|destruction)\b/gi, 'playfully topple'],
  [/\b(ruins?|rubble)\b/gi, 'colorful building blocks'],
  [/\b(scary|horror|terrifying|creepy|menacing)\b/gi, 'silly'],
  [/\bfight(s|ing)?\b/gi, 'cartoon showdown'],
];

function hebrewWord(word: string): RegExp {
  return new RegExp(`(^|[^${HEB}])([והבלמשכ]?)${word}(?=$|[^${HEB}])`, 'g');
}

const HEBREW_PATTERNS = HEBREW_SOFTEN.map(([word, soft]) => ({ pattern: hebrewWord(word), word, soft }));

/** Soften Hebrew + English text. Idempotent: running it twice gives the same result. */
export function softenText(text: string): string {
  let out = text;
  for (const { pattern, word, soft } of HEBREW_PATTERNS) {
    // When the replacement extends the original word ("רובה" → "רובה מים"), skip already-softened text.
    const suffix = soft.startsWith(word) ? soft.slice(word.length) : null;
    out = out.replace(pattern, (match: string, before: string, prefix: string, offset: number, whole: string) => {
      if (suffix && whole.startsWith(suffix, offset + match.length)) return match;
      return `${before}${prefix}${soft}`;
    });
  }
  for (const [pattern, soft] of ENGLISH_SOFTEN) out = out.replace(pattern, soft);
  return out;
}

export function softenList(items: string[]): string[] {
  return items.map(softenText);
}

/** True when the text contained something that had to be softened. */
export function needsSoftening(text: string): boolean {
  return softenText(text) !== text;
}

/** Hebrew characters must never reach image/video models. */
export function containsHebrew(text: string): boolean {
  return new RegExp(`[${HEB}]`).test(text);
}

/** Last line of defense for prompts: soften + strip any leftover Hebrew. */
export function sanitizePrompt(prompt: string): string {
  return softenText(prompt)
    .replace(new RegExp(`[${HEB}]+`, 'g'), '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
