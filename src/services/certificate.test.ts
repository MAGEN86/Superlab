import { describe, expect, it } from 'vitest';
import { certificateText } from './certificate';

const day = new Date('2026-12-14T10:00:00Z');

describe('certificate – the words', () => {
  it('speaks to a girl / a boy in the right Hebrew form', () => {
    const girl = certificateText({ name: 'נועה', gender: 'girl' }, { heroes: 3, books: 2 }, 'he', day);
    expect(girl.title).toBe('תעודת מדענית-על');
    expect(girl.name).toBe('נועה');
    expect(girl.body).toBe('על שהמציאה 3 גיבורי-על וכתבה 2 ספרים במעבדה הסודית!');
    const boy = certificateText({ name: 'בן', gender: 'boy' }, { heroes: 1, books: 1 }, 'he', day);
    expect(boy.title).toBe('תעודת מדען-על');
    expect(boy.body).toBe('על שהמציא גיבור-על אחד וכתב ספר אחד במעבדה הסודית!');
  });

  it('without a gender: no verb at all, and the right "ו" / "ו-"', () => {
    expect(certificateText({ name: 'א' }, { heroes: 4, books: 3 }, 'he', day).body).toBe('על 4 גיבורי-על ו-3 ספרים מהמעבדה הסודית!');
    expect(certificateText({ name: 'א' }, { heroes: 4, books: 1 }, 'he', day).body).toBe('על 4 גיבורי-על וספר אחד מהמעבדה הסודית!');
    expect(certificateText({ name: 'א' }, { heroes: 2, books: 0 }, 'he', day).body).toBe('על 2 גיבורי-על מהמעבדה הסודית!');
    expect(certificateText({ name: 'א' }, { heroes: 2, books: 0 }, 'he', day).title).toBe('תעודת כבוד');
  });

  it('no heroes yet: thanks for joining; a girl with heroes and no books: no "wrote"', () => {
    expect(certificateText({ name: 'א', gender: 'girl' }, { heroes: 0, books: 0 }, 'he', day).body).toBe('על שהצטרפה למעבדה הסודית!');
    expect(certificateText({ name: 'א', gender: 'girl' }, { heroes: 2, books: 0 }, 'he', day).body).toBe('על שהמציאה 2 גיבורי-על במעבדה הסודית!');
  });

  it('English and the date in the app language', () => {
    const en = certificateText({ name: 'Ben', gender: 'boy' }, { heroes: 2, books: 1 }, 'en', day);
    expect(en.body).toBe('for inventing 2 superheroes and writing one book in the secret lab!');
    expect(en.date).toBe('14 December 2026');
    expect(certificateText({ name: 'Ben' }, { heroes: 2, books: 3 }, 'en', day).body).toBe('for 2 superheroes and 3 books from the secret lab!');
    expect(certificateText({ name: 'א' }, { heroes: 1, books: 0 }, 'he', day).date).toContain('2026');
  });
});
