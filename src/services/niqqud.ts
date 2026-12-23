/**
 * Hebrew niqqud (vowel points) – pure text helpers.
 * The marks always come from the AI; the LETTERS always come from the original text: `mergeNiqqud` moves the marks over
 * word by word, so a changed, added or missing word never reaches the child – that word only stays plain.
 */

/** Vowel points, cantillation and dots – without the maqaf ־ and the other punctuation in the same Unicode range. */
const MARKS = '\\u0591-\\u05BD\\u05BF\\u05C1\\u05C2\\u05C4\\u05C5\\u05C7';
const HAS_MARK = new RegExp(`[${MARKS}]`);
const ALL_MARKS = new RegExp(`[${MARKS}]`, 'g');
const HEBREW_WORD = new RegExp(`[א-ת](?:[א-ת]|[${MARKS}])*`, 'g');

export const stripNiqqud = (text: string): string => text.replace(ALL_MARKS, '');

/**
 * Same letters? Pointed Hebrew is written in "ktiv haser": the reading letters ו / י of plain spelling drop out
 * (אייל → אַיִל, לייזר → לֵיזֶר, שמיים → שָׁמַיִם) – that is allowed, and only that.
 */
export function sameLetters(plain: string, pointed: string): boolean {
  let j = 0;
  for (const letter of plain) {
    if (j < pointed.length && letter === pointed[j]) j++;
    else if (letter !== 'ו' && letter !== 'י') return false;
  }
  return j === pointed.length;
}

/** Words that should carry niqqud and don't (a single letter, like the ב of "ב-BOOM", is not counted). */
export const plainWords = (text: string): string[] => (text.match(HEBREW_WORD) ?? []).filter((w) => w.length > 1 && !HAS_MARK.test(w));

/** Puts `words` in place of the text's plain words, in order (`plainWords` → the same words, now with niqqud). */
export function fillPlainWords(text: string, words: readonly string[]): string {
  let at = 0;
  return text.replace(HEBREW_WORD, (w) => (w.length > 1 && !HAS_MARK.test(w) ? (words[at++] ?? w) : w));
}

/** Is the text written with niqqud? One pointed word ("בּוּם!") in a plain text is not enough: most words must have it. */
export function isPointed(text: string): boolean {
  const words = text.match(HEBREW_WORD) ?? [];
  const pointed = words.filter((w) => HAS_MARK.test(w)).length;
  return pointed > 0 && pointed * 2 >= words.length;
}

/**
 * `text` with the niqqud of `pointed` – word by word (longest common run of words). Everything else – punctuation,
 * emoji, spaces, words the AI changed or skipped, words that already have niqqud – stays exactly as in `text`.
 */
export function mergeNiqqud(text: string, pointed: string): string {
  const from = text.match(HEBREW_WORD) ?? [];
  const to = pointed.match(HEBREW_WORD) ?? [];
  if (from.length === 0 || to.length === 0) return text;
  const plainFrom = from.map(stripNiqqud);
  const plainTo = to.map(stripNiqqud);
  const same = (i: number, j: number) => sameLetters(plainFrom[i], plainTo[j]);
  // best[i][j] = the most words that can be matched from word i of the text and word j of the pointed one.
  const best = Array.from({ length: from.length + 1 }, () => new Array<number>(to.length + 1).fill(0));
  for (let i = from.length - 1; i >= 0; i--) {
    for (let j = to.length - 1; j >= 0; j--) {
      best[i][j] = Math.max(best[i + 1][j], best[i][j + 1], same(i, j) ? best[i + 1][j + 1] + 1 : 0);
    }
  }
  const out = [...from];
  for (let i = 0, j = 0; i < from.length && j < to.length; ) {
    if (same(i, j) && best[i][j] === best[i + 1][j + 1] + 1) {
      if (!HAS_MARK.test(from[i])) out[i] = to[j];
      i++;
      j++;
    } else if (best[i + 1][j] >= best[i][j + 1]) i++;
    else j++;
  }
  let at = 0;
  return text.replace(HEBREW_WORD, () => out[at++]);
}
