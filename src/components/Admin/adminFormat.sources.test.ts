import { describe, expect, it } from 'vitest';
import { sourceRows } from './adminFormat';

describe('sourceRows (📣 where new users came from)', () => {
  it('names the share links, keeps the owner’s own names, and adds the users who came without a link', () => {
    const rows = sourceRows(10, [
      { source: 'share-book', users: 4 },
      { source: 'fb-moms', users: 2 },
    ]);
    expect(rows).toEqual([
      { source: 'share-book', label: '📤 שיתוף ספר', users: 4, percent: 40 },
      { source: 'fb-moms', label: '🔗 fb-moms', users: 2, percent: 20 },
      { source: '', label: '❓ בלי קישור מסומן', users: 4, percent: 40 },
    ]);
  });

  it('nothing yet → no rows', () => {
    expect(sourceRows(0, [])).toEqual([]);
  });
});
