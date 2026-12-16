import type { ArtStyle, FusionLayout } from '../../types/hero';
import { createRng, randomInt, type Rng } from '../random';

/**
 * Mock Mode hero illustration: a colorful, always-valid inline SVG data URL.
 * Fusion is shown by stacking the two animal emojis according to the chosen layout.
 */

export interface HeroImageInput {
  emojis: [string, string];
  fusionLayout: FusionLayout;
  artStyle: ArtStyle;
  colors: string[];
  /** First letter of the hero name, shown on the chest emblem. */
  initial: string;
  /** Emojis of selected powers / gear, orbiting the hero. */
  extras: string[];
  seed: number;
}

const SIZE = 512;

export function esc(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function background(style: ArtStyle, rng: Rng, accent: string): string {
  if (style === 'comic') {
    const buildings = Array.from({ length: 9 }, (_, i) => {
      const w = randomInt(rng, 40, 70);
      const h = randomInt(rng, 120, 280);
      const x = i * 60 - 10;
      const neon = ['#f0abfc', '#67e8f9', '#fde047', '#86efac'][i % 4];
      return `<rect x="${x}" y="${SIZE - h - 40}" width="${w}" height="${h}" rx="4" fill="#312e81" opacity="0.85"/>
        <rect x="${x + 8}" y="${SIZE - h - 20}" width="${w - 16}" height="6" rx="3" fill="${neon}" opacity="0.8"/>`;
    }).join('');
    return `<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4c1d95"/><stop offset="0.6" stop-color="#6366f1"/><stop offset="1" stop-color="#38bdf8"/></linearGradient></defs>
      <rect width="${SIZE}" height="${SIZE}" fill="url(#bg)"/>${buildings}
      <rect y="${SIZE - 60}" width="${SIZE}" height="60" fill="#1e1b4b" opacity="0.6"/>`;
  }
  if (style === 'pixar') {
    return `<defs><radialGradient id="bg" cx="0.5" cy="0.4" r="0.75"><stop offset="0" stop-color="#ffffff"/><stop offset="0.55" stop-color="${accent}" stop-opacity="0.35"/><stop offset="1" stop-color="${accent}" stop-opacity="0.7"/></radialGradient></defs>
      <rect width="${SIZE}" height="${SIZE}" fill="#fef3c7"/><rect width="${SIZE}" height="${SIZE}" fill="url(#bg)"/>
      <ellipse cx="256" cy="470" rx="170" ry="26" fill="#1e1b4b" opacity="0.18"/>`;
  }
  if (style === 'anime') {
    const lines = Array.from({ length: 12 }, (_, i) => {
      const y = randomInt(rng, 20, SIZE - 20);
      return `<rect x="${i % 2 ? 0 : 300}" y="${y}" width="${randomInt(rng, 120, 210)}" height="4" rx="2" fill="#ffffff" opacity="0.55"/>`;
    }).join('');
    return `<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbcfe8"/><stop offset="1" stop-color="#a5b4fc"/></linearGradient></defs>
      <rect width="${SIZE}" height="${SIZE}" fill="url(#bg)"/>${lines}`;
  }
  if (style === 'watercolor') {
    const blobs = ['#fde68a', '#bae6fd', '#fbcfe8', '#bbf7d0', accent]
      .map((c) => `<circle cx="${randomInt(rng, 40, SIZE - 40)}" cy="${randomInt(rng, 40, SIZE - 40)}" r="${randomInt(rng, 90, 170)}" fill="${c}" opacity="0.35"/>`)
      .join('');
    return `<rect width="${SIZE}" height="${SIZE}" fill="#fffbeb"/>${blobs}`;
  }
  if (style === 'plush') {
    const stitches = Array.from({ length: 9 }, (_, i) => `<line x1="${20 + i * 56}" y1="${SIZE - 52}" x2="${44 + i * 56}" y2="${SIZE - 52}" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity="0.8"/>`).join('');
    return `<rect width="${SIZE}" height="${SIZE}" fill="#fce7f3"/>
      <circle cx="90" cy="100" r="40" fill="#fde68a" opacity="0.8"/>
      <path d="M0 410 Q128 380 256 405 T512 395 V512 H0Z" fill="#a7f3d0"/>${stitches}
      <ellipse cx="256" cy="470" rx="160" ry="24" fill="#1e1b4b" opacity="0.12"/>`;
  }
  if (style === 'clay') {
    return `<rect width="${SIZE}" height="${SIZE}" fill="#fed7aa"/>
      <path d="M0 400 Q128 360 256 390 T512 380 V512 H0Z" fill="#86efac"/>
      <circle cx="430" cy="90" r="46" fill="#fde047"/>
      <ellipse cx="256" cy="470" rx="160" ry="24" fill="#1e1b4b" opacity="0.15"/>`;
  }
  if (style === 'pixel') {
    const blocks = Array.from({ length: 16 }, (_, i) => {
      const h = randomInt(rng, 1, 4) * 32;
      return `<rect x="${i * 32}" y="${SIZE - 64 - h}" width="32" height="${h}" fill="${i % 2 ? '#22c55e' : '#16a34a'}"/>`;
    }).join('');
    return `<rect width="${SIZE}" height="${SIZE}" fill="#60a5fa"/>
      <rect x="64" y="64" width="96" height="32" fill="#ffffff"/><rect x="96" y="32" width="32" height="32" fill="#ffffff"/>
      <rect x="352" y="96" width="96" height="32" fill="#ffffff"/>${blocks}
      <rect y="${SIZE - 64}" width="${SIZE}" height="64" fill="#a16207"/>`;
  }
  if (style === 'crayon') {
    const scribbles = ['#f87171', '#facc15', '#4ade80', '#60a5fa', '#c084fc']
      .map((c, i) => `<path d="M${randomInt(rng, 0, 60)} ${60 + i * 95} q60 -30 120 0 t120 0 t120 0 t120 0" stroke="${c}" stroke-width="10" fill="none" stroke-linecap="round" opacity="0.55"/>`)
      .join('');
    return `<rect width="${SIZE}" height="${SIZE}" fill="#ffffff"/>${scribbles}`;
  }
  const rays = Array.from({ length: 14 }, (_, i) => {
    const angle = (i / 14) * Math.PI * 2;
    const x = 256 + Math.cos(angle) * 520;
    const y = 300 + Math.sin(angle) * 520;
    const x2 = 256 + Math.cos(angle + 0.12) * 520;
    const y2 = 300 + Math.sin(angle + 0.12) * 520;
    return `<polygon points="256,300 ${x},${y} ${x2},${y2}" fill="#fff7ed" opacity="0.18"/>`;
  }).join('');
  return `<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f97316"/><stop offset="0.55" stop-color="#facc15"/><stop offset="1" stop-color="#fb7185"/></linearGradient></defs>
    <rect width="${SIZE}" height="${SIZE}" fill="url(#bg)"/>${rays}
    <path d="M0 440 Q128 400 256 430 T512 420 V512 H0Z" fill="#7c2d12" opacity="0.35"/>`;
}

function sparkles(rng: Rng): string {
  return Array.from({ length: 16 }, () => {
    const x = randomInt(rng, 10, SIZE - 10);
    const y = randomInt(rng, 10, SIZE - 120);
    const r = randomInt(rng, 2, 5);
    return `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" opacity="${(0.4 + rng() * 0.6).toFixed(2)}"/>`;
  }).join('');
}

/** The hero drawing in a 512×512 coordinate space – reused by story scenes for consistency. */
export function creatureMarkup(input: HeroImageInput): string {
  const [first, second] = input.emojis.map(esc);
  const [cape, emblem, belt] = [input.colors[0] ?? '#ef4444', input.colors[1] ?? '#facc15', input.colors[2] ?? '#2563eb'];
  const capeShape = `<path d="M196 200 Q150 300 120 400 Q256 440 392 400 Q362 300 316 200 Z" fill="${cape}" stroke="#1e1b4b" stroke-width="6" stroke-linejoin="round"/>`;
  const emblemShape = `<g transform="translate(256 292)"><circle r="30" fill="${emblem}" stroke="#1e1b4b" stroke-width="5"/>
      <text y="11" text-anchor="middle" font-family="Rubik, Arial, sans-serif" font-weight="900" font-size="32" fill="#1e1b4b">${esc(input.initial)}</text></g>`;
  const beltShape = `<rect x="196" y="330" width="120" height="16" rx="8" fill="${belt}" stroke="#1e1b4b" stroke-width="4"/>`;

  if (input.fusionLayout === 'free') {
    return `${capeShape}
      <text x="200" y="330" text-anchor="middle" font-size="170" transform="rotate(-8 200 300)">${first}</text>
      <text x="320" y="360" text-anchor="middle" font-size="150" transform="rotate(10 320 320)" opacity="0.95">${second}</text>
      ${beltShape}${emblemShape}`;
  }
  const [top, bottom] = input.fusionLayout === 'bottom-top' ? [second, first] : [first, second];
  return `${capeShape}
    <text x="256" y="455" text-anchor="middle" font-size="190">${bottom}</text>
    ${beltShape}${emblemShape}
    <text x="256" y="250" text-anchor="middle" font-size="150">${top}</text>`;
}

function orbit(extras: string[]): string {
  const spots = [
    [70, 110],
    [440, 110],
    [60, 300],
    [452, 300],
    [120, 40],
    [392, 40],
  ];
  return extras
    .slice(0, spots.length)
    .map(([emoji], i) => `<text x="${spots[i][0]}" y="${spots[i][1]}" text-anchor="middle" font-size="44">${esc(emoji)}</text>`)
    .join('');
}

export function renderHeroSvg(input: HeroImageInput): string {
  const rng = createRng(input.seed);
  const accent = input.colors[0] ?? '#7c3aed';
  const extras = input.extras.map((e) => [...e][0] ?? '✨');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}" width="${SIZE}" height="${SIZE}">
    ${background(input.artStyle, rng, accent)}
    ${sparkles(rng)}
    <g>${creatureMarkup(input)}</g>
    ${orbit(extras)}
  </svg>`;
}

/** Transparent hero "sticker" (no background) for the animated fallback movie. */
export function renderHeroCutout(input: HeroImageInput): string {
  return svgToDataUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}" width="${SIZE}" height="${SIZE}">${creatureMarkup(input)}</svg>`,
  );
}

export function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function renderHeroImage(input: HeroImageInput): string {
  return svgToDataUrl(renderHeroSvg(input));
}
