import { describe, expect, it } from 'vitest';
import { floodFill, wallsFrom } from './fill';
import { coverage, dotsAlongContour, lineArtFromImage, silhouette, traceContour, type Rgba } from './lineArt';

const SIZE = 64;

/** Transparent square canvas with a filled colored disc (like a mock hero "sticker"). */
function disc(transparent = true): Rgba {
  const data = new Uint8ClampedArray(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = (y * SIZE + x) * 4;
      const inside = Math.hypot(x - 32, y - 32) < 20;
      if (inside) data.set([220, 40, 40, 255], i);
      else data.set(transparent ? [0, 0, 0, 0] : [255, 255, 255, 255], i);
    }
  }
  return { data, size: SIZE };
}

describe('lineArt', () => {
  it('draws an outline around a shape and nothing in empty paper', () => {
    const lines = lineArtFromImage(disc(false));
    expect(lines[32 * SIZE + 12]).toBe(1); // on the rim (x = 12)
    expect(lines[32 * SIZE + 32]).toBe(0); // middle of the disc
    expect(lines[2 * SIZE + 2]).toBe(0); // paper
  });

  it('finds the silhouette from transparency and from line art', () => {
    const fromAlpha = silhouette(disc(true))!;
    expect(fromAlpha).not.toBeNull();
    expect(coverage(fromAlpha)).toBeGreaterThan(0.25);
    expect(coverage(fromAlpha)).toBeLessThan(0.36);
    const fromLines = silhouette(disc(false));
    expect(fromLines).not.toBeNull();
  });

  it('places about the requested number of dots, starting at the top', () => {
    const mask = silhouette(disc(true))!;
    const contour = traceContour(mask, SIZE);
    expect(contour.length).toBeGreaterThan(80);
    const dots = dotsAlongContour(contour, 12, SIZE);
    expect(dots.length).toBeGreaterThanOrEqual(8);
    expect(dots.length).toBeLessThanOrEqual(16);
    expect(Math.min(...dots.map((d) => d.y))).toBe(dots[0].y);
  });
});

describe('floodFill', () => {
  it('colors one region without crossing a black line, and can re-color it', () => {
    const w = 10;
    const data = new Uint8ClampedArray(w * w * 4).fill(255);
    for (let y = 0; y < w; y++) data.set([0, 0, 0, 255], (y * w + 5) * 4); // vertical line at x = 5
    const walls = wallsFrom(data);
    expect(floodFill(data, walls, w, w, 1, 1, [255, 0, 0])).toBe(50);
    expect([...data.slice(0, 3)]).toEqual([255, 0, 0]);
    expect([...data.slice((5 * w + 8) * 4, (5 * w + 8) * 4 + 3)]).toEqual([255, 255, 255]); // other side untouched
    expect(floodFill(data, walls, w, w, 2, 2, [0, 0, 255])).toBe(50);
    expect(floodFill(data, walls, w, w, 5, 3, [0, 0, 255])).toBe(0); // tapping the line itself does nothing
  });
});
