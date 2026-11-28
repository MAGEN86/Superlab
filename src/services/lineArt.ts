/**
 * Pure image algorithms for printable coloring pages (no DOM – unit tested).
 * All images are square `size × size`; masks are Uint8Array with 0/1 per pixel (1 = black ink).
 */

export interface Rgba {
  data: Uint8ClampedArray;
  size: number;
}

const idx = (x: number, y: number, size: number) => y * size + x;

/** RGB composited on white (transparent pixels become white paper). */
function onWhite({ data, size }: Rgba): Float32Array[] {
  const n = size * size;
  const channels = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  for (let i = 0; i < n; i++) {
    const a = data[i * 4 + 3] / 255;
    for (let c = 0; c < 3; c++) channels[c][i] = data[i * 4 + c] * a + 255 * (1 - a);
  }
  return channels;
}

/** Separable box blur with the given radius (fast, also at 1024 px). */
function boxBlur(src: Float32Array, size: number, radius: number): Float32Array {
  if (radius <= 0) return src;
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  const pass = (from: Float32Array, to: Float32Array, horizontal: boolean) => {
    for (let line = 0; line < size; line++) {
      const at = (k: number) => (horizontal ? idx(k, line, size) : idx(line, k, size));
      let sum = 0;
      let count = 0;
      for (let k = 0; k < Math.min(radius, size); k++) {
        sum += from[at(k)];
        count++;
      }
      for (let k = 0; k < size; k++) {
        if (k + radius < size) {
          sum += from[at(k + radius)];
          count++;
        }
        if (k - radius - 1 >= 0) {
          sum -= from[at(k - radius - 1)];
          count--;
        }
        to[at(k)] = sum / count;
      }
    }
  };
  pass(src, tmp, true);
  pass(tmp, out, false);
  return out;
}

/** Sobel edge strength (max over R, G, B so equal-brightness color borders still show). */
export function edgeMagnitude(image: Rgba, blurRadius = 1): Float32Array {
  const { size } = image;
  const channels = onWhite(image).map((c) => boxBlur(c, size, blurRadius));
  const mag = new Float32Array(size * size);
  for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      let best = 0;
      for (const ch of channels) {
        const p = (dx: number, dy: number) => ch[idx(x + dx, y + dy, size)];
        const gx = p(1, -1) + 2 * p(1, 0) + p(1, 1) - p(-1, -1) - 2 * p(-1, 0) - p(-1, 1);
        const gy = p(-1, 1) + 2 * p(0, 1) + p(1, 1) - p(-1, -1) - 2 * p(0, -1) - p(1, -1);
        best = Math.max(best, Math.hypot(gx, gy) / 4);
      }
      mag[idx(x, y, size)] = best;
    }
  }
  return mag;
}

export function threshold(values: Float32Array, limit: number): Uint8Array {
  const out = new Uint8Array(values.length);
  for (let i = 0; i < values.length; i++) out[i] = values[i] >= limit ? 1 : 0;
  return out;
}

/** Ink from an image that already is black line art on white (AI coloring page). */
export function darkPixels(image: Rgba, limit = 150): Uint8Array {
  const { data, size } = image;
  const out = new Uint8Array(size * size);
  for (let i = 0; i < out.length; i++) {
    const a = data[i * 4 + 3] / 255;
    const lum = (0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]) * a + 255 * (1 - a);
    out[i] = lum < limit ? 1 : 0;
  }
  return out;
}

/** Grows ink by `radius` pixels (round brush) – bold lines that are easy to color inside. */
export function thicken(mask: Uint8Array, size: number, radius: number): Uint8Array {
  if (radius <= 0) return mask;
  const offsets: [number, number][] = [];
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) if (dx * dx + dy * dy <= radius * radius + radius) offsets.push([dx, dy]);
  }
  const out = new Uint8Array(mask.length);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!mask[idx(x, y, size)]) continue;
      for (const [dx, dy] of offsets) {
        const xx = x + dx;
        const yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < size && yy < size) out[idx(xx, yy, size)] = 1;
      }
    }
  }
  return out;
}

/** Connected components (4-neighbour). Returns a label per pixel (0 = not in mask) and the sizes. */
export function components(mask: Uint8Array, size: number): { labels: Int32Array; sizes: number[] } {
  const labels = new Int32Array(mask.length);
  const sizes = [0];
  const stack: number[] = [];
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || labels[start]) continue;
    const label = sizes.length;
    let count = 0;
    labels[start] = label;
    stack.push(start);
    while (stack.length) {
      const i = stack.pop()!;
      count++;
      const x = i % size;
      const neighbours = [x > 0 ? i - 1 : -1, x < size - 1 ? i + 1 : -1, i - size, i + size];
      for (const j of neighbours) {
        if (j >= 0 && j < mask.length && mask[j] && !labels[j]) {
          labels[j] = label;
          stack.push(j);
        }
      }
    }
    sizes.push(count);
  }
  return { labels, sizes };
}

/** Drops ink specks smaller than `minSize` pixels (noise, shading). */
export function removeSmall(mask: Uint8Array, size: number, minSize: number): Uint8Array {
  const { labels, sizes } = components(mask, size);
  return mask.map((v, i) => (v && sizes[labels[i]] >= minSize ? 1 : 0));
}

/**
 * Fills tiny white holes between lines with ink. Areas too small for a child to color
 * (busy feather / fur detail) disappear, so the page looks clear and bold.
 */
export function fillSmallPockets(mask: Uint8Array, size: number, maxArea: number): Uint8Array {
  const paper = mask.map((v) => (v ? 0 : 1));
  const { labels, sizes } = components(paper, size);
  return mask.map((v, i) => (v || sizes[labels[i]] < maxArea ? 1 : 0));
}

export function coverage(mask: Uint8Array): number {
  let on = 0;
  for (const v of mask) on += v;
  return on / mask.length;
}

export interface LineArtOptions {
  /** true = the picture already is black-on-white line art (AI coloring page). */
  isLineArt?: boolean;
  /** Edge strength needed for a line when tracing a colored picture. */
  limit?: number;
}

/**
 * Clean coloring-page line art: bold lines, no specks, no tiny holes.
 * Works on AI line art (keeps the dark lines) and on colored pictures (traces color borders).
 */
export function lineArtFromImage(image: Rgba, options: LineArtOptions = {}): Uint8Array {
  const { size } = image;
  const unit = size / 512; // tuned at 512 px
  if (options.isLineArt) {
    // AI line art is already clean: keep every small detail (spots, stones), only drop dust and
    // make hairlines printable. Never fill small pockets here (see .claude/skills/coloring-page).
    const ink = removeSmall(darkPixels(image), size, Math.max(2, Math.round(6 * unit * unit)));
    return thicken(ink, size, unit >= 2 ? 1 : 0);
  }
  let ink = threshold(edgeMagnitude(image, Math.max(1, Math.round(unit * 1.5))), options.limit ?? 34);
  ink = removeSmall(ink, size, Math.round(28 * unit * unit));
  ink = fillSmallPockets(ink, size, Math.round(70 * unit * unit));
  return ink;
}

/** Bounding rectangle of the ink (null when empty), padded by `pad` pixels and clamped to the image. */
export function inkRect(mask: Uint8Array, size: number, pad = 0): { x: number; y: number; w: number; h: number } | null {
  let minX = size;
  let minY = size;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!mask[idx(x, y, size)]) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < 0) return null;
  const x = Math.max(0, minX - pad);
  const y = Math.max(0, minY - pad);
  return { x, y, w: Math.min(size, maxX + pad + 1) - x, h: Math.min(size, maxY + pad + 1) - y };
}
