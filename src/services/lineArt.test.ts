import { describe, expect, it } from 'vitest';
import { floodFill, wallsFrom } from './fill';
import { coverage, fillSmallPockets, lineArtFromImage, removeSmall, thicken, type Rgba } from './lineArt';

const SIZE = 128;

/** Square canvas with a filled colored disc (like a mock hero "sticker"). */
function disc(transparent = true): Rgba {
  const data = new Uint8ClampedArray(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = (y * SIZE + x) * 4;
      const inside = Math.hypot(x - 64, y - 64) < 40;
      if (inside) data.set([220, 40, 40, 255], i);
      else data.set(transparent ? [0, 0, 0, 0] : [255, 255, 255, 255], i);
    }
  }
  return { data, size: SIZE };
}

describe('lineArt', () => {
  it('traces a bold outline around a shape and leaves the inside white to color', () => {
    for (const transparent of [true, false]) {
      const lines = lineArtFromImage(disc(transparent));
      expect(lines[64 * SIZE + 24]).toBe(1); // on the rim (x = 24)
      expect(lines[64 * SIZE + 64]).toBe(0); // middle of the disc – big area to color
      expect(lines[4 * SIZE + 4]).toBe(0); // paper
    }
  });

  it('keeps AI line art faithful: lines and small details stay, small areas are NOT filled', () => {
    const data = new Uint8ClampedArray(SIZE * SIZE * 4).fill(255);
    const ink = (x: number, y: number) => data.set([20, 20, 20, 255], (y * SIZE + x) * 4);
    for (let x = 10; x < 118; x++) ink(x, 60); // long 1-px line
    // a tiny closed "stone" (5×5 outline) – a detail kids should be able to color
    for (let k = 0; k < 5; k++) {
      ink(90 + k, 90);
      ink(90 + k, 94);
      ink(90, 90 + k);
      ink(94, 90 + k);
    }
    const lines = lineArtFromImage({ data, size: SIZE }, { isLineArt: true });
    expect(lines[60 * SIZE + 64]).toBe(1);
    expect(lines[90 * SIZE + 92]).toBe(1); // stone outline kept
    expect(lines[92 * SIZE + 92]).toBe(0); // inside of the stone stays white
  });

  it('removes specks, thickens lines and fills holes too small to color', () => {
    const mask = new Uint8Array(20 * 20);
    mask[5 * 20 + 5] = 1; // speck
    expect(coverage(removeSmall(mask, 20, 3))).toBe(0);
    expect(thicken(mask, 20, 1).reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(5);
    // ring of ink with a 1-pixel hole inside
    const ring = new Uint8Array(20 * 20);
    for (let y = 8; y <= 10; y++) for (let x = 8; x <= 10; x++) ring[y * 20 + x] = 1;
    ring[9 * 20 + 9] = 0;
    expect(fillSmallPockets(ring, 20, 4)[9 * 20 + 9]).toBe(1);
    expect(fillSmallPockets(ring, 20, 4)[0]).toBe(0); // the big outside area stays paper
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
    expect([...data.slice((5 * w + 8) * 4, (5 * w + 8) * 4 + 3)]).toEqual([255, 255, 255]);
    expect(floodFill(data, walls, w, w, 2, 2, [0, 0, 255])).toBe(50);
    expect(floodFill(data, walls, w, w, 5, 3, [0, 0, 255])).toBe(0);
  });
});

describe('inkRect', () => {
  it('finds a padded rectangle around the drawing', async () => {
    const { inkRect } = await import('./lineArt');
    const mask = new Uint8Array(100 * 100);
    mask[40 * 100 + 30] = 1;
    mask[60 * 100 + 50] = 1;
    expect(inkRect(mask, 100, 2)).toEqual({ x: 28, y: 38, w: 25, h: 25 });
    expect(inkRect(new Uint8Array(16), 4)).toBeNull();
  });
});
