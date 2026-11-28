/**
 * Tap-to-color ("bucket") fill for on-screen coloring. Pure – works on raw RGBA pixels.
 * Walls come from the ORIGINAL line art, so a colored area can be re-colored any number of times
 * and the fill never leaks through the black lines.
 */

/** Built once from the clean coloring sheet: 0 = paper, 1 = soft rim of a line (painted, not crossed), 2 = line core. */
export function wallsFrom(data: Uint8ClampedArray, darkLimit = 170, coreLimit = 90): Uint8Array {
  const walls = new Uint8Array(data.length / 4);
  for (let i = 0; i < walls.length; i++) {
    const lum = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
    walls[i] = lum < coreLimit ? 2 : lum < darkLimit ? 1 : 0;
  }
  return walls;
}

export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/**
 * Fills the region around (x, y) with `color`. Returns the number of painted pixels
 * (0 when the tap hit a line). Edge pixels next to a line are painted too, so no white halo remains.
 */
export function floodFill(
  data: Uint8ClampedArray,
  walls: Uint8Array,
  width: number,
  height: number,
  x: number,
  y: number,
  color: [number, number, number],
): number {
  const sx = Math.floor(x);
  const sy = Math.floor(y);
  if (sx < 0 || sy < 0 || sx >= width || sy >= height) return 0;
  const start = sy * width + sx;
  if (walls[start]) return 0;
  const seen = new Uint8Array(walls.length);
  const stack = [start];
  seen[start] = 1;
  let painted = 0;
  const paint = (i: number) => {
    data[i * 4] = color[0];
    data[i * 4 + 1] = color[1];
    data[i * 4 + 2] = color[2];
    data[i * 4 + 3] = 255;
  };
  while (stack.length) {
    const i = stack.pop()!;
    paint(i);
    painted++;
    const px = i % width;
    const neighbours = [px > 0 ? i - 1 : -1, px < width - 1 ? i + 1 : -1, i - width, i + width];
    for (const j of neighbours) {
      if (j < 0 || j >= walls.length || seen[j]) continue;
      seen[j] = 1;
      if (walls[j]) {
        // tint the soft (anti-aliased) rim of the line so no white halo stays; the dark core stays black
        if (walls[j] === 1) paint(j);
        continue;
      }
      stack.push(j);
    }
  }
  return painted;
}
