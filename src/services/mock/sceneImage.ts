import type { StoryArenaId, StoryTone } from '../../types/hero';
import { createRng, pick, randomInt, type Rng } from '../random';
import { creatureMarkup, esc, svgToDataUrl, type HeroImageInput } from './heroImage';

/** Mock Mode story scene: 16:9 SVG with the arena, the SAME hero drawing as the card, and the beat's action. */

export type StoryBeat =
  | 'intro'
  | 'explore'
  | 'helper'
  | 'challenge'
  | 'try'
  | 'twist'
  | 'teamwork'
  | 'power'
  | 'party'
  | 'ending';

/** Extra beats of long (10-page) stories reuse the picture layout of a similar beat. */
const LAYOUT_OF: Partial<Record<StoryBeat, StoryBeat>> = { explore: 'intro', helper: 'intro', twist: 'challenge', teamwork: 'power', party: 'ending' };

export interface SceneImageInput {
  arena: StoryArenaId;
  tone: StoryTone;
  beat: StoryBeat;
  hero: HeroImageInput;
  villainEmoji: string;
  /** Emoji of the power used on the "power" beat. */
  powerEmoji: string;
  seed: number;
}

const W = 800;
const H = 450;

function arenaBackground(arena: StoryArenaId, rng: Rng): string {
  switch (arena) {
    case 'future-city': {
      const towers = Array.from({ length: 12 }, (_, i) => {
        const h = randomInt(rng, 140, 300);
        const neon = ['#f0abfc', '#67e8f9', '#fde047'][i % 3];
        return `<rect x="${i * 68}" y="${H - h}" width="56" height="${h}" rx="6" fill="#4338ca" opacity="0.9"/><rect x="${i * 68 + 10}" y="${H - h + 16}" width="36" height="6" rx="3" fill="${neon}"/>`;
      }).join('');
      const cars = Array.from({ length: 3 }, () => `<ellipse cx="${randomInt(rng, 40, 760)}" cy="${randomInt(rng, 40, 140)}" rx="22" ry="8" fill="#f472b6"/>`).join('');
      return `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7c3aed"/><stop offset="1" stop-color="#38bdf8"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#sky)"/>${cars}${towers}`;
    }
    case 'magic-jungle': {
      const leaves = Array.from({ length: 18 }, () => `<circle cx="${randomInt(rng, 0, W)}" cy="${randomInt(rng, 0, 160)}" r="${randomInt(rng, 30, 70)}" fill="#15803d" opacity="0.7"/>`).join('');
      const flowers = Array.from({ length: 8 }, () => `<text x="${randomInt(rng, 20, 780)}" y="${randomInt(rng, 380, 440)}" font-size="34">🌺</text>`).join('');
      return `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bbf7d0"/><stop offset="1" stop-color="#22c55e"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#sky)"/>${leaves}<rect y="${H - 70}" width="${W}" height="70" fill="#166534" opacity="0.6"/>${flowers}`;
    }
    case 'space': {
      const stars = Array.from({ length: 60 }, () => `<circle cx="${randomInt(rng, 0, W)}" cy="${randomInt(rng, 0, H)}" r="${randomInt(rng, 1, 3)}" fill="#fff" opacity="${(0.4 + rng() * 0.6).toFixed(2)}"/>`).join('');
      return `<rect width="${W}" height="${H}" fill="#1e1b4b"/>${stars}<circle cx="660" cy="90" r="60" fill="#fb923c"/><ellipse cx="660" cy="90" rx="95" ry="16" fill="none" stroke="#fde047" stroke-width="6"/><circle cx="110" cy="360" r="38" fill="#38bdf8" opacity="0.8"/>`;
    }
    case 'underwater': {
      const bubbles = Array.from({ length: 25 }, () => `<circle cx="${randomInt(rng, 0, W)}" cy="${randomInt(rng, 0, H)}" r="${randomInt(rng, 4, 14)}" fill="none" stroke="#e0f2fe" stroke-width="2" opacity="0.8"/>`).join('');
      const weeds = Array.from({ length: 10 }, (_, i) => `<path d="M${i * 85 + 20} ${H} q 20 -60 0 -120 q -20 -40 0 -80" stroke="#16a34a" stroke-width="10" fill="none" stroke-linecap="round"/>`).join('');
      return `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7dd3fc"/><stop offset="1" stop-color="#1d4ed8"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#sky)"/>${weeds}${bubbles}<text x="640" y="120" font-size="40">🐠</text><text x="90" y="80" font-size="32">🐟</text>`;
    }
    case 'candy-land': {
      const sweets = Array.from({ length: 12 }, () => `<text x="${randomInt(rng, 10, 770)}" y="${randomInt(rng, 330, 445)}" font-size="${randomInt(rng, 30, 48)}">${pick(rng, ['🍭', '🍬', '🧁', '🍩', '🍫'])}</text>`).join('');
      return `${gradient('#fbcfe8', '#f9a8d4')}<path d="M0 360 Q200 300 400 350 T800 330 V450 H0Z" fill="#a78bfa" opacity="0.6"/>${sweets}<text x="660" y="100" font-size="56">🌈</text>`;
    }
    case 'dino-island': {
      const palms = Array.from({ length: 6 }, (_, i) => `<text x="${i * 140 + 10}" y="${randomInt(rng, 400, 440)}" font-size="54">🌴</text>`).join('');
      return `${gradient('#bae6fd', '#fde68a')}<polygon points="560,330 650,150 740,330" fill="#a16207"/><circle cx="650" cy="125" r="26" fill="#e5e7eb" opacity="0.9"/><rect y="${H - 90}" width="${W}" height="90" fill="#65a30d" opacity="0.75"/>${palms}<text x="90" y="300" font-size="60">🦕</text>`;
    }
    case 'snow-kingdom': {
      const flakes = Array.from({ length: 40 }, () => `<circle cx="${randomInt(rng, 0, W)}" cy="${randomInt(rng, 0, H)}" r="${randomInt(rng, 2, 5)}" fill="#fff" opacity="0.9"/>`).join('');
      return `${gradient('#1e3a8a', '#7dd3fc')}<path d="M0 120 Q200 60 400 110 T800 90" stroke="#86efac" stroke-width="18" fill="none" opacity="0.5"/><rect y="${H - 80}" width="${W}" height="80" fill="#f8fafc"/><text x="620" y="380" font-size="80">🏰</text>${flakes}`;
    }
    case 'magic-castle': {
      const sparkles = Array.from({ length: 14 }, () => `<text x="${randomInt(rng, 0, W)}" y="${randomInt(rng, 20, 300)}" font-size="${randomInt(rng, 16, 30)}">✨</text>`).join('');
      return `${gradient('#c4b5fd', '#f0abfc')}<rect x="560" y="170" width="180" height="200" fill="#a78bfa"/><polygon points="550,170 600,90 650,170" fill="#7c3aed"/><polygon points="650,170 700,90 750,170" fill="#7c3aed"/><rect y="${H - 70}" width="${W}" height="70" fill="#86efac" opacity="0.7"/><text x="70" y="140" font-size="44">📚</text>${sparkles}`;
    }
    default:
      return `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fde68a"/><stop offset="1" stop-color="#f472b6"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#sky)"/><path d="M0 380 Q200 320 400 370 T800 350 V450 H0Z" fill="#a3e635" opacity="0.7"/><text x="680" y="90" font-size="56">🌈</text>`;
  }
}

function gradient(top: string, bottom: string): string {
  return `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#sky)"/>`;
}

function nightOverlay(): string {
  return `<rect width="${W}" height="${H}" fill="#1e1b4b" opacity="0.45"/><circle cx="700" cy="70" r="36" fill="#fef9c3"/><circle cx="716" cy="60" r="32" fill="#312e81" opacity="0.9"/>`;
}

function beatLayer(input: SceneImageInput, rng: Rng): { heroX: number; heroY: number; heroScale: number; heroRotate: number; extra: string } {
  const villain = (x: number, y: number, size: number, rotate = 0) =>
    `<text x="${x}" y="${y}" font-size="${size}" text-anchor="middle" transform="rotate(${rotate} ${x} ${y})">${esc(input.villainEmoji)}</text>`;

  switch (LAYOUT_OF[input.beat] ?? input.beat) {
    case 'intro':
      return { heroX: 400, heroY: 225, heroScale: 0.75, heroRotate: 0, extra: `<text x="560" y="140" font-size="48">👋</text>` };
    case 'challenge':
      return { heroX: 560, heroY: 235, heroScale: 0.65, heroRotate: 4, extra: `${villain(190, 330, 150, -6)}<text x="420" y="110" font-size="60">❗</text>` };
    case 'try':
      return {
        heroX: 420,
        heroY: 250,
        heroScale: 0.6,
        heroRotate: -24,
        extra: `<text x="330" y="420" font-size="54">🍌</text><text x="520" y="110" font-size="46">💫</text>${villain(150, 320, 110, 8)}<text x="120" y="160" font-size="42">😂</text>`,
      };
    case 'power': {
      const sparks = Array.from({ length: 10 }, () => `<text x="${randomInt(rng, 220, 520)}" y="${randomInt(rng, 120, 360)}" font-size="${randomInt(rng, 22, 40)}">✨</text>`).join('');
      return {
        heroX: 580,
        heroY: 220,
        heroScale: 0.7,
        heroRotate: -6,
        extra: `<polygon points="330,160 380,200 440,170 420,230 480,260 410,275 420,340 370,300 320,340 330,280 270,260 330,235" fill="#fde047" stroke="#f97316" stroke-width="6"/><text x="375" y="268" font-size="44" text-anchor="middle">${esc(input.powerEmoji)}</text>${sparks}${villain(130, 340, 100, 25)}`,
      };
    }
    case 'ending':
    default: {
      const party =
        input.tone === 'bedtime'
          ? `<text x="560" y="150" font-size="44" fill="#fff">💤</text>`
          : Array.from({ length: 16 }, () => `<rect x="${randomInt(rng, 0, W)}" y="${randomInt(rng, 0, 200)}" width="10" height="16" rx="2" fill="${['#f472b6', '#facc15', '#22c55e', '#38bdf8'][randomInt(rng, 0, 3)]}" transform="rotate(${randomInt(rng, 0, 90)})"/>`).join('') +
            `<text x="170" y="330" font-size="80">${esc(input.villainEmoji)}</text><text x="230" y="250" font-size="40">🎉</text>`;
      return { heroX: 450, heroY: 230, heroScale: 0.72, heroRotate: input.tone === 'bedtime' ? 0 : 6, extra: party };
    }
  }
}

export function renderSceneSvg(input: SceneImageInput): string {
  const rng = createRng(input.seed);
  const layer = beatLayer(input, rng);
  const night = input.tone === 'bedtime' && input.beat === 'ending';
  // Hero drawing lives in a 512×512 box; center it at (heroX, heroY).
  const s = layer.heroScale;
  const hero = `<g transform="translate(${layer.heroX - 256 * s} ${layer.heroY - 256 * s}) rotate(${layer.heroRotate} ${256 * s} ${256 * s}) scale(${s})">${creatureMarkup(input.hero)}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
    ${arenaBackground(input.arena, rng)}
    ${night ? nightOverlay() : ''}
    ${layer.extra}
    ${hero}
  </svg>`;
}

export function renderSceneImage(input: SceneImageInput): string {
  return svgToDataUrl(renderSceneSvg(input));
}
