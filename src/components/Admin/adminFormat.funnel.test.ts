import { describe, expect, it } from 'vitest';
import { funnelRows, purchaseTotals } from './adminFormat';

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

describe('purchaseTotals', () => {
  const rows = [
    { product_id: 'credits_12', credits: 12, test: false, created_at: '2026-12-05T10:00:00Z' },
    { product_id: 'credits_5', credits: 5, test: false, created_at: '2026-11-20T10:00:00Z' },
    { product_id: 'credits_50', credits: 50, test: true, created_at: '2026-12-06T10:00:00Z' },
  ];
  it('counts real purchases, tests apart, estimates ₪ before and after VAT + Google', () => {
    expect(purchaseTotals(rows)).toEqual({ count: 2, credits: 17, gross: 14.8, net: 10.66, tests: 1 });
  });
  it('since a date', () => {
    expect(purchaseTotals(rows, new Date('2026-12-01T00:00:00Z'))).toMatchObject({ count: 1, credits: 12, tests: 1 });
  });
});
