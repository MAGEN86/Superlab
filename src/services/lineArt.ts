/**
 * Pure image algorithms for the printable activity pages (no DOM – unit tested).
 * All images are square `size × size`; masks/edges are Uint8Array with 0/1 per pixel.
 */

export interface Rgba {
  data: Uint8ClampedArray;
  size: number;
}

export interface Point {
  x: number;
  y: number;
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

function boxBlur(src: Float32Array, size: number): Float32Array {
  const out = new Float32Array(src.length);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let sum = 0;
      let count = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= size || yy >= size) continue;
          sum += src[idx(xx, yy, size)];
          count++;
        }
      }
      out[idx(x, y, size)] = sum / count;
    }
  }
  return out;
}

/** Sobel edge strength (max over R, G, B so equal-brightness color borders still show). */
export function edgeMagnitude(image: Rgba): Float32Array {
  const { size } = image;
  const channels = onWhite(image).map((c) => boxBlur(c, size));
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

export function dilate(mask: Uint8Array, size: number, times = 1): Uint8Array {
  let cur = mask;
  for (let t = 0; t < times; t++) {
    const next = new Uint8Array(cur.length);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        let on = 0;
        for (let dy = -1; dy <= 1 && !on; dy++) {
          for (let dx = -1; dx <= 1 && !on; dx++) {
            const xx = x + dx;
            const yy = y + dy;
            if (xx >= 0 && yy >= 0 && xx < size && yy < size && cur[idx(xx, yy, size)]) on = 1;
          }
        }
        next[idx(x, y, size)] = on;
      }
    }
    cur = next;
  }
  return cur;
}

export function erode(mask: Uint8Array, size: number, times = 1): Uint8Array {
  const inverted = mask.map((v) => (v ? 0 : 1));
  return dilate(inverted, size, times).map((v) => (v ? 0 : 1));
}

/** Connected components (4-neighbour). Returns a label per pixel (0 = background) and the sizes. */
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
      const y = (i - x) / size;
      const neighbours = [x > 0 ? i - 1 : -1, x < size - 1 ? i + 1 : -1, y > 0 ? i - size : -1, y < size - 1 ? i + size : -1];
      for (const j of neighbours) {
        if (j >= 0 && mask[j] && !labels[j]) {
          labels[j] = label;
          stack.push(j);
        }
      }
    }
    sizes.push(count);
  }
  return { labels, sizes };
}

/** Drops specks smaller than `minSize` pixels (shading noise). */
export function removeSmall(mask: Uint8Array, size: number, minSize: number): Uint8Array {
  const { labels, sizes } = components(mask, size);
  return mask.map((v, i) => (v && sizes[labels[i]] >= minSize ? 1 : 0));
}

export function largestComponent(mask: Uint8Array, size: number): Uint8Array {
  const { labels, sizes } = components(mask, size);
  let best = 0;
  for (let l = 1; l < sizes.length; l++) if (sizes[l] > (sizes[best] ?? 0)) best = l;
  return mask.map((_, i) => (best && labels[i] === best ? 1 : 0));
}

/** Everything NOT reachable from the image border without crossing a "wall" pixel. Holes are filled. */
export function enclosedBy(walls: Uint8Array, size: number): Uint8Array {
  const outside = new Uint8Array(walls.length);
  const stack: number[] = [];
  const push = (i: number) => {
    if (!walls[i] && !outside[i]) {
      outside[i] = 1;
      stack.push(i);
    }
  };
  for (let k = 0; k < size; k++) {
    push(idx(k, 0, size));
    push(idx(k, size - 1, size));
    push(idx(0, k, size));
    push(idx(size - 1, k, size));
  }
  while (stack.length) {
    const i = stack.pop()!;
    const x = i % size;
    if (x > 0) push(i - 1);
    if (x < size - 1) push(i + 1);
    if (i >= size) push(i - size);
    if (i < walls.length - size) push(i + size);
  }
  return outside.map((v) => (v ? 0 : 1));
}

export function coverage(mask: Uint8Array): number {
  let on = 0;
  for (const v of mask) on += v;
  return on / mask.length;
}

/** Black line art: 1 = ink. Thick, speck-free lines that are easy for kids to color inside. */
export function lineArtFromImage(image: Rgba, options: { limit?: number; thickness?: number } = {}): Uint8Array {
  const { size } = image;
  const edges = threshold(edgeMagnitude(image), options.limit ?? 38);
  const clean = removeSmall(edges, size, Math.max(12, Math.round(size / 24)));
  return dilate(clean, size, options.thickness ?? 1);
}

/**
 * Silhouette of the hero.
 * - Transparent cutouts (mock heroes): straight from the alpha channel.
 * - Opaque pictures: the area enclosed by the line art (works great on white-background line art).
 * Returns null when no sensible silhouette was found.
 */
export function silhouette(image: Rgba, lineArt?: Uint8Array): Uint8Array | null {
  const { data, size } = image;
  let hasAlpha = false;
  const alpha = new Uint8Array(size * size);
  for (let i = 0; i < alpha.length; i++) {
    alpha[i] = data[i * 4 + 3] > 60 ? 1 : 0;
    if (data[i * 4 + 3] < 250) hasAlpha = true;
  }
  let mask: Uint8Array;
  if (hasAlpha && coverage(alpha) < 0.95) {
    // close small gaps between the stacked emoji parts so the body is one piece
    mask = erode(dilate(alpha, size, 4), size, 4);
  } else {
    const walls = dilate(lineArt ?? lineArtFromImage(image), size, 2);
    mask = enclosedBy(walls, size);
  }
  mask = largestComponent(enclosedBy(mask, size).map((v, i) => v | mask[i]), size);
  const share = coverage(mask);
  return share > 0.04 && share < 0.85 ? mask : null;
}

/** Outer boundary of a (single, hole-free) mask, clockwise in screen coordinates (Moore tracing). */
export function traceContour(mask: Uint8Array, size: number): Point[] {
  const at = (x: number, y: number) => x >= 0 && y >= 0 && x < size && y < size && mask[idx(x, y, size)] === 1;
  let start = -1;
  for (let i = 0; i < mask.length && start < 0; i++) if (mask[i]) start = i;
  if (start < 0) return [];
  const sx = start % size;
  const sy = (start - sx) / size;
  // 8 directions clockwise starting west (screen coords, y down)
  const dirs = [
    [-1, 0],
    [-1, -1],
    [0, -1],
    [1, -1],
    [1, 0],
    [1, 1],
    [0, 1],
    [-1, 1],
  ];
  const points: Point[] = [{ x: sx, y: sy }];
  let cx = sx;
  let cy = sy;
  let back = 0; // we entered the start pixel from the west (it is the first pixel of its row)
  const limit = mask.length * 2;
  for (let step = 0; step < limit; step++) {
    let found = false;
    for (let k = 1; k <= 8; k++) {
      const d = (back + k) % 8;
      const nx = cx + dirs[d][0];
      const ny = cy + dirs[d][1];
      if (at(nx, ny)) {
        cx = nx;
        cy = ny;
        back = (d + 4) % 8;
        found = true;
        break;
      }
    }
    if (!found) break; // single pixel
    if (cx === sx && cy === sy) break;
    points.push({ x: cx, y: cy });
  }
  return points;
}

function perpendicularDistance(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  return Math.abs(dy * p.x - dx * p.y + b.x * a.y - b.y * a.x) / len;
}

/** Ramer–Douglas–Peucker on an open polyline. */
export function simplify(points: Point[], epsilon: number): Point[] {
  if (points.length < 3) return points.slice();
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    let best = -1;
    let bestDist = 0;
    for (let i = a + 1; i < b; i++) {
      const d = perpendicularDistance(points[i], points[a], points[b]);
      if (d > bestDist) {
        bestDist = d;
        best = i;
      }
    }
    if (best >= 0 && bestDist > epsilon) {
      keep[best] = 1;
      stack.push([a, best], [best, b]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

/** Removes points closer than `minGap` to the previous kept point (numbers must not overlap). */
function spaced(points: Point[], minGap: number): Point[] {
  const out: Point[] = [];
  for (const p of points) {
    const prev = out[out.length - 1];
    if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) >= minGap) out.push(p);
  }
  while (out.length > 3 && Math.hypot(out[0].x - out[out.length - 1].x, out[0].y - out[out.length - 1].y) < minGap) out.pop();
  return out;
}

/**
 * Dot-to-dot points along a closed contour: about `target` dots. Corners first (RDP) so the shape is
 * recognisable, then long stretches are filled evenly so no gap is too long for a child.
 * Starts at the top of the drawing and goes clockwise.
 */
export function dotsAlongContour(contour: Point[], target: number, size: number): Point[] {
  const n = contour.length;
  if (n < 8 || target < 3) return [];
  const dist = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);
  // close the loop: split at the farthest point so RDP sees two open halves
  let far = 0;
  contour.forEach((p, i) => {
    if (dist(p, contour[0]) > dist(contour[far], contour[0])) far = i;
  });
  const cornersAt = (eps: number) => {
    const first = simplify(contour.slice(0, far + 1), eps);
    const second = simplify([...contour.slice(far), contour[0]], eps);
    const indices = [...first, ...second.slice(1, -1)].map((p) => contour.indexOf(p));
    return [...new Set(indices)].filter((i) => i >= 0).sort((a, b) => a - b);
  };
  const wantCorners = Math.max(3, Math.round(target * 0.45));
  let lo = 0.3;
  let hi = size / 4;
  let corners = cornersAt(hi);
  for (let i = 0; i < 22; i++) {
    const mid = (lo + hi) / 2;
    const found = cornersAt(mid);
    if (Math.abs(found.length - wantCorners) < Math.abs(corners.length - wantCorners)) corners = found;
    if (found.length > wantCorners) lo = mid;
    else hi = mid;
  }
  // fill long stretches evenly (contour steps are ~1 px, so index distance ≈ arc length)
  const maxGap = (n / target) * 1.15;
  const indices: number[] = [];
  corners.forEach((a, k) => {
    const b = corners[(k + 1) % corners.length];
    const gap = (b - a + n) % n || n;
    const extra = Math.floor(gap / maxGap);
    indices.push(a);
    for (let j = 1; j <= extra; j++) indices.push((a + Math.round((gap * j) / (extra + 1))) % n);
  });
  const dots = spaced(
    indices.map((i) => contour[i]),
    size / 36,
  );
  // start at the top-most dot (ties: the right-most, natural for Hebrew readers)
  let top = 0;
  dots.forEach((p, i) => {
    if (p.y < dots[top].y || (p.y === dots[top].y && p.x > dots[top].x)) top = i;
  });
  return [...dots.slice(top), ...dots.slice(0, top)];
}

/** Outward unit normal at dot i (for placing the number outside the drawing). */
export function outwardNormal(dots: Point[], i: number, mask: Uint8Array, size: number): Point {
  const prev = dots[(i - 1 + dots.length) % dots.length];
  const next = dots[(i + 1) % dots.length];
  let nx = next.y - prev.y;
  let ny = -(next.x - prev.x);
  const len = Math.hypot(nx, ny) || 1;
  nx /= len;
  ny /= len;
  const probe = (s: number) => {
    const x = Math.round(dots[i].x + nx * s);
    const y = Math.round(dots[i].y + ny * s);
    return x >= 0 && y >= 0 && x < size && y < size && mask[idx(x, y, size)] === 1;
  };
  if (probe(6)) return { x: -nx, y: -ny };
  return { x: nx, y: ny };
}

/** Rounds a silhouette for dot-to-dot: fills narrow gaps (e.g. between wing and body) so the path is easy to follow. */
export function smoothShape(mask: Uint8Array, size: number, radius = Math.round(size / 48)): Uint8Array {
  const closed = erode(dilate(mask, size, radius), size, radius);
  return largestComponent(enclosedBy(closed, size).map((v, i) => v | closed[i]), size);
}
