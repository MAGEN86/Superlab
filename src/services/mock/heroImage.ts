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
