/**
 * Offline Hebrew → English dictionary for free-text items in Mock Mode
 * (in Live Mode the text model translates instead). Unknown words fall back to a neutral phrase,
 * so Hebrew never leaks into prompts.
 */

const EXTRA_ANIMALS: Record<string, string> = {
  'חילזון': 'snail',
  'עכביש': 'friendly spider',
  'לוויתן': 'whale',
  'זברה': 'zebra',
  'דוב': 'bear',
  'שועל': 'fox',
  'נחש': 'friendly snake',
  'צפרדע': 'frog',
  'פרפר': 'butterfly',
  'עטלף': 'bat',
  'חמור': 'donkey',
  'פרה': 'cow',
  'תרנגול': 'rooster',
  'ברווז': 'duck',
  'קיפוד': 'hedgehog',
  'דינוזאור': 'dinosaur',
  'גמל': 'camel',
  'יען': 'ostrich',
  'סנאי': 'squirrel',
  'עכבר': 'mouse',
  'היפופוטם': 'hippo',
  'קרנף': 'rhino',
  'פלמינגו': 'flamingo',
  'קואלה': 'koala',
  'לטאה': 'lizard',
  'כלב': 'dog',
  'חזיר': 'pig',
  'כבשה': 'sheep',
  'עז': 'goat',
  'טווס': 'peacock',
  'ציפור': 'bird',
  'דג': 'fish',
  'סרטן': 'crab',
  'מדוזה': 'jellyfish',
  'גורילה': 'gorilla',
  'צ\'יטה': 'cheetah',
  'יונה': 'dove',
  'חרגול': 'grasshopper',
  'נמלה': 'ant',
  'ברדלס': 'cheetah',
};

const EXTRA_WORDS: Record<string, string> = {
  'קרח': 'ice',
  'ברק': 'lightning',
  'רעם': 'thunder',
  'רוח': 'wind',
  'אדמה': 'earth',
  'צמחים': 'plants',
  'קסם': 'magic',
  'טלפורטציה': 'teleporting',
  'שחייה': 'super swimming',
  'קפיצה': 'super jumping',
  'הגדלה': 'growing giant',
  'הקטנה': 'shrinking tiny',
  'כתר': 'a shiny crown',
  'מגן': 'a round hero shield',
  'כובע': 'a fun hat',
  'תיק': 'a hero backpack',
  'כנפיים': 'extra wings',
  'מגפיים': 'hero boots',
  'כפפות': 'hero gloves',
  'שרביט': 'a magic wand',
  'קשת': 'a toy bow with glowing suction-cup arrows',
  'פטיש': 'a giant cartoon hammer',
  'מטריה': 'a magic umbrella',
  'ג\'טפק': 'a rocket jetpack',
  'סקייטבורד': 'a skateboard',
};

const PREFIXES = /^[והבלמשכ]/;

function lookup(dict: Record<string, string>, word: string): string | undefined {
  const clean = word.trim().replace(/[!?.,"]/g, '');
  return dict[clean] ?? (PREFIXES.test(clean) ? dict[clean.slice(1)] : undefined);
}

export function translateAnimal(hebrew: string): string | undefined {
  return lookup(EXTRA_ANIMALS, hebrew);
}

/** Translates each Hebrew word it knows; returns undefined if nothing was recognized. */
export function translatePhrase(hebrew: string): string | undefined {
  const whole = lookup(EXTRA_WORDS, hebrew) ?? lookup(EXTRA_ANIMALS, hebrew);
  if (whole) return whole;
  const parts = hebrew
    .split(/\s+/)
    .map((w) => lookup(EXTRA_WORDS, w) ?? lookup(EXTRA_ANIMALS, w))
    .filter((w): w is string => Boolean(w));
  return parts.length ? parts.join(' ') : undefined;
}
