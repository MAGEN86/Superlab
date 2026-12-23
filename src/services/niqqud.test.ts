import { describe, expect, it } from 'vitest';
import { isPointed, mergeNiqqud, plainWords } from './niqqud';

describe('mergeNiqqud', () => {
  it('lays the marks over the original: punctuation, quotes and emoji stay', () => {
    expect(mergeNiqqud('"שלום!" אמר דג 🐟', 'שָׁלוֹם אָמַר דָּג')).toBe('"שָׁלוֹם!" אָמַר דָּג 🐟');
    expect(mergeNiqqud('בשמיים, לעזור לכולם', 'בַּשָּׁמַיִם, לַעֲזֹר לְכֻלָּם')).toBe('בַּשָּׁמַיִם, לַעֲזֹר לְכֻלָּם');
    expect(mergeNiqqud("ג'ירפה", "גִ'ירָפָה")).toBe("גִ'ירָפָה");
  });

  it('a changed, added or missing word never reaches the text – the words around it still get their niqqud', () => {
    expect(mergeNiqqud('הספר של דני', 'הַסֵּפֶר שֶׁל יוֹסִי')).toBe('הַסֵּפֶר שֶׁל דני');
    expect(mergeNiqqud('דג קטן שט', 'דָּג גָּדוֹל קָטָן שָׁט')).toBe('דָּג קָטָן שָׁט');
    expect(mergeNiqqud('דג קטן שט', 'דָּג שָׁט')).toBe('דָּג קטן שָׁט');
    expect(mergeNiqqud('דג קטן', '')).toBe('דג קטן');
  });

  it('fills only what is missing', () => {
    expect(mergeNiqqud('בּוּם! דג', 'בֹּם דָּג')).toBe('בּוּם! דָּג');
  });
});

it('isPointed: most of the words, not one pointed word in a plain text', () => {
  expect(isPointed('בּוּם! כולם צחקו חזק')).toBe(false);
  expect(isPointed('שָׁלוֹם יָם')).toBe(true);
  expect(isPointed('Hello')).toBe(false);
});

it('plainWords: Hebrew words without niqqud (single letters do not count)', () => {
  expect(plainWords('שָׁלוֹם דני, ב-BOOM')).toEqual(['דני']);
});
