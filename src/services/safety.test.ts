import { describe, expect, it } from 'vitest';
import { containsHebrew, needsSoftening, sanitizePrompt, softenText } from './safety';

describe('softenText – Hebrew', () => {
  it('softens violent words, including with prefixes', () => {
    expect(softenText('יש לו אקדח')).toBe('יש לו רובה מים');
    expect(softenText('הוא רוצה להרוג את הנבל')).toBe('הוא רוצה לנצח בדגדוגים את הנבל');
    expect(softenText('עם הפצצה')).toBe('עם הבלון קונפטי');
    expect(softenText('ודם בכל מקום')).toBe('ונצנצים בכל מקום');
  });

  it('does not touch innocent words that contain the same letters', () => {
    expect(softenText('אדם טוב')).toBe('אדם טוב');
    expect(softenText('קדימה לשדה')).toBe('קדימה לשדה');
    expect(softenText('מתנה')).toBe('מתנה');
  });

  it('is idempotent', () => {
    const once = softenText('רובה וזומבי מפחיד');
    expect(softenText(once)).toBe(once);
  });

  it('keeps light-action items (sword, club) as they are', () => {
    expect(needsSoftening('חרב קסומה')).toBe(false);
    expect(needsSoftening('נבוט')).toBe(false);
  });
});

describe('softenText – English', () => {
  it('turns violence into slapstick', () => {
    expect(softenText('a scary monster with a gun destroys the city')).toBe('a silly monster with a water blaster playfully topple the city');
    expect(softenText('Blood and bombs')).toBe('glitter and confetti balloon');
  });
});

describe('sanitizePrompt', () => {
  it('removes all Hebrew and collapses spaces', () => {
    const out = sanitizePrompt('A hero קיקי flying   high');
    expect(containsHebrew(out)).toBe(false);
    expect(out).toBe('A hero flying high');
  });
});
