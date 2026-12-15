/**
 * 🪟 The broken-glass pattern of a duel's losing card (HallDuel → Shatter), in % of the picture (0–100).
 * Like real safety glass: crooked cracks run out from the hit (each bends a few times), two uneven rings of cracks
 * cross them, and the pieces between are uneven – small splinters near the hit, big pieces at the edge.
 * Made once with a fixed seed (the same pattern every time, no Math.random in render).
 */

export type Pt = readonly [number, number];

export interface GlassShard {
  /** CSS clip-path polygon. */
  clip: string;
  /** Where it flies (px, before it falls), its spin (deg) and when it lets go (s). */
  dx: number;
  dy: number;
  spin: number;
  delay: number;
}

export interface Glass {
  impact: Pt;
  /** Crack lines (SVG polyline points), drawn before the pieces fall and left on the empty pane. */
  cracks: string[];
  shards: GlassShard[];
}

/** A small seeded random (mulberry32). */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const round = (n: number) => Math.round(n * 10) / 10;
const at = (p: Pt, angle: number, r: number): Pt => [round(p[0] + Math.cos(angle) * r), round(p[1] + Math.sin(angle) * r)];
const polygon = (pts: readonly Pt[]) => `polygon(${pts.map(([x, y]) => `${x}% ${y}%`).join(', ')})`;
const line = (pts: readonly Pt[]) => pts.map(([x, y]) => `${x},${y}`).join(' ');

/** How far a ray from p at `angle` goes before it leaves the 0–100 square. */
function toEdge(p: Pt, angle: number): number {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const tx = dx > 0 ? (100 - p[0]) / dx : dx < 0 ? -p[0] / dx : Infinity;
  const ty = dy > 0 ? (100 - p[1]) / dy : dy < 0 ? -p[1] / dy : Infinity;
  return Math.min(tx, ty);
}

const TAU = 2 * Math.PI;
const norm = (a: number) => ((a % TAU) + TAU) % TAU;

export function makeGlass(seed = 7, impact: Pt = [54, 40], rays = 9): Glass {
  const rnd = seeded(seed);
  const jitter = (n: number) => (rnd() * 2 - 1) * n;
  const start = rnd() * TAU;
  const angles = Array.from({ length: rays }, (_, k) => norm(start + (k * TAU) / rays + jitter(0.26))).sort((a, b) => a - b);

  // Each crack: the hit → a bend near it → a bend half way → a bend near the edge → the edge.
  const radials = angles.map((a) => {
    const d = toEdge(impact, a);
    const r1 = at(impact, a + jitter(0.14), d * (0.16 + rnd() * 0.1));
    const r2 = at(impact, a + jitter(0.1), d * (0.46 + rnd() * 0.16));
    const m = at(impact, a + jitter(0.06), d * (0.76 + rnd() * 0.1));
    const e = at(impact, a, d);
    return { a, r1, r2, m, e };
  });

  const corners: { a: number; p: Pt }[] = (
    [
      [0, 0],
      [100, 0],
      [100, 100],
      [0, 100],
    ] as Pt[]
  ).map((p) => ({ a: norm(Math.atan2(p[1] - impact[1], p[0] - impact[0])), p }));
  /** The square's corners between two cracks (in turning order). */
  const cornersBetween = (from: number, to: number) => {
    const span = norm(to - from);
    return corners
      .map((c) => ({ ...c, off: norm(c.a - from) }))
      .filter((c) => c.off > 0 && c.off < span)
      .sort((x, y) => x.off - y.off)
      .map((c) => c.p);
  };

  const shards: GlassShard[] = [];
  const add = (pts: Pt[], ring: 0 | 1 | 2) => {
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
    const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    const push = [0.9, 1.2, 1.5][ring];
    shards.push({
      clip: polygon(pts),
      dx: round((cx - impact[0]) * push + jitter(6)),
      dy: round((cy - impact[1]) * push * 0.6 + jitter(4)),
      spin: round((rnd() < 0.5 ? -1 : 1) * (15 + rnd() * 50)),
      delay: round((0.14 + ring * 0.05 + rnd() * 0.06) * 100) / 100,
    });
  };

  radials.forEach((c, k) => {
    const n = radials[(k + 1) % rays];
    add([impact, c.r1, n.r1], 0);
    add([c.r1, c.r2, n.r2, n.r1], 1);
    add([c.r2, c.m, c.e, ...cornersBetween(c.a, n.a), n.e, n.m, n.r2], 2);
  });

  const cracks = radials.map((c) => line([impact, c.r1, c.r2, c.m, c.e]));
  // The rings of cracks – a few pieces of the outer ring stay whole (real glass doesn't crack evenly).
  radials.forEach((c, k) => {
    const n = radials[(k + 1) % rays];
    cracks.push(line([c.r1, n.r1]));
    if (rnd() > 0.25) cracks.push(line([c.r2, n.r2]));
  });

  return { impact, cracks, shards };
}

/** The one pattern the duel uses. */
export const GLASS = makeGlass();
