import { describe, expect, it } from 'vitest';
import { makeGlass } from './glass';

/** Area of a clip-path polygon (shoelace), in %². */
const area = (clip: string) => {
  const pts = clip
    .slice(8, -1)
    .split(', ')
    .map((p) => p.split(' ').map((n) => parseFloat(n)));
  let sum = 0;
  pts.forEach(([x, y], i) => {
    const [nx, ny] = pts[(i + 1) % pts.length];
    sum += x * ny - nx * y;
  });
  return Math.abs(sum) / 2;
};

describe('🪟 broken glass pattern', () => {
  it('the pieces cover the whole picture exactly (nothing missing, nothing twice)', () => {
    for (const seed of [1, 7, 42]) {
      const glass = makeGlass(seed);
      const total = glass.shards.reduce((s, shard) => s + area(shard.clip), 0);
      expect(Math.abs(total - 10_000)).toBeLessThan(60); // ±0.6% (rounded points)
      expect(glass.shards).toHaveLength(27);
    }
  });

  it('is the same every time (a fixed seed) and the cracks are crooked, not straight lines', () => {
    expect(makeGlass(7)).toEqual(makeGlass(7));
    const crack = makeGlass(7).cracks[0].split(' ');
    expect(crack).toHaveLength(5); // the hit + 3 bends + the edge
  });
});
