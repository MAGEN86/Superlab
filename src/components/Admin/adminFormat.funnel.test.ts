import { describe, expect, it } from 'vitest';
import { funnelRows } from './adminFormat';

describe('funnelRows', () => {
  it('percentages of everyone + the drop from the step before, the worst drop marked', () => {
    const { rows, worst } = funnelRows([
      { step: 'open', users: 100 },
      { step: 'creator-1', users: 80 },
      { step: 'creator-2', users: 40 },
      { step: 'hero-made', users: 36 },
      { step: 'story-open', users: 10 },
      { step: 'story-made', users: 5 },
    ]);
    expect(rows.map((r) => r.ofAll)).toEqual([100, 80, 40, 36, 10, 5]);
    expect(rows.map((r) => r.drop)).toEqual([0, 20, 50, 10, 0, 50]);
    expect(worst).toBe('creator-2'); // the first of the biggest drops
  });

  it('no data → zeros, nothing marked', () => {
    const { rows, worst } = funnelRows([{ step: 'open', users: 0 }, { step: 'creator-1', users: 0 }]);
    expect(rows.every((r) => r.ofAll === 0 && r.drop === 0)).toBe(true);
    expect(worst).toBeNull();
  });
});
