import type { Hero } from '../types/hero';
import { getLiveProvider } from './aiService';
import { heroArtInput } from './mock/heroArt';
import { renderHeroCutout } from './mock/heroImage';
import { buildColoringPrompt, NEGATIVE_PROMPT } from './promptBuilder';
import { isRasterDataUrl, type LiveProvider } from './providers/types';
import {
  dotsAlongContour,
  erode,
  lineArtFromImage,
  outwardNormal,
  silhouette,
  smoothShape,
  traceContour,
  type Point,
  type Rgba,
} from './lineArt';

/**
 * Printable activity pages made from a hero: a coloring page and a numbered dot-to-dot.
 * Line art comes from the AI (when live images are on) or is traced in the browser from the hero picture.
 * Pages are A4 portrait PNG data URLs (not stored – rebuilt on demand in about a second).
 */

export type DotLevel = 'easy' | 'medium' | 'hard';
export const DOT_COUNTS: Record<DotLevel, number> = { easy: 24, medium: 40, hard: 60 };

/** Processing resolution of the analysis (square). */
const WORK = 512;
/** A4 portrait at ~150 dpi. */
const PAGE_W = 1240;
const PAGE_H = 1754;
const ART = 1080;
const INK = '#1e1b4b';

export interface HeroLineArt {
  /** 1 = ink, WORK × WORK. */
  lines: Uint8Array;
  /** Silhouette of the hero (null = not found → dot-to-dot uses a simple fallback shape). */
  mask: Uint8Array | null;
  /** True when the AI drew the line art. */
  fromAi: boolean;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image failed to load'));
    img.src = url;
  });
}

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('canvas not supported');
  return [c, ctx];
}

async function rgbaOf(url: string, opaqueWhite: boolean): Promise<Rgba> {
  const img = await loadImage(url);
  const [, ctx] = canvas(WORK, WORK);
  if (opaqueWhite) {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, WORK, WORK);
  }
  const scale = Math.min(WORK / img.naturalWidth, WORK / img.naturalHeight);
  const w = img.naturalWidth * scale;
  const h = img.naturalHeight * scale;
  ctx.drawImage(img, (WORK - w) / 2, (WORK - h) / 2, w, h);
  return { data: ctx.getImageData(0, 0, WORK, WORK).data, size: WORK };
}

const cache = new Map<string, Promise<HeroLineArt>>();

async function buildLineArt(hero: Hero, provider: LiveProvider | null): Promise<HeroLineArt> {
  if (provider?.canGenerateImages) {
    try {
      const url = await provider.generateImage({
        prompt: buildColoringPrompt(hero.characterBible),
        negativePrompt: `${NEGATIVE_PROMPT}, color, shading, gray, background scenery`,
        aspectRatio: '1:1',
        referenceImage: isRasterDataUrl(hero.imageUrl) ? hero.imageUrl : undefined,
      });
      const image = await rgbaOf(url, true);
      // AI line art is already black on white: keep the dark pixels as ink.
      const lines = new Uint8Array(WORK * WORK);
      for (let i = 0; i < lines.length; i++) {
        const d = image.data;
        lines[i] = d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2] < 3 * 140 ? 1 : 0;
      }
      return { lines, mask: silhouette(image, lines), fromAi: true };
    } catch {
      // fall through to the in-browser tracing
    }
  }
  // Mock heroes: trace the transparent "sticker" (no background) – clean outlines, perfect silhouette.
  const isMockArt = !isRasterDataUrl(hero.imageUrl);
  const image = isMockArt ? await rgbaOf(renderHeroCutout(heroArtInput(hero, hero.variant)), false) : await rgbaOf(hero.imageUrl, true);
  const lines = lineArtFromImage(image, { limit: isMockArt ? 34 : 42 });
  return { lines, mask: silhouette(image, lines), fromAi: false };
}

export function heroLineArt(hero: Hero, provider: LiveProvider | null = getLiveProvider()): Promise<HeroLineArt> {
  const key = `${hero.id}|${hero.variant}|${hero.updatedAt}`;
  let pending = cache.get(key);
  if (!pending) {
    pending = buildLineArt(hero, provider);
    cache.set(key, pending);
    pending.catch(() => cache.delete(key));
  }
  return pending;
}

/** Ink mask → canvas with dark lines (soft edges from upscaling look like a real pen). */
function inkCanvas(lines: Uint8Array, color: string): HTMLCanvasElement {
  const [c, ctx] = canvas(WORK, WORK);
  const img = ctx.createImageData(WORK, WORK);
  const [r, g, b] = [parseInt(color.slice(1, 3), 16), parseInt(color.slice(3, 5), 16), parseInt(color.slice(5, 7), 16)];
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i]) continue;
    img.data.set([r, g, b, 255], i * 4);
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

async function ensureFonts(): Promise<void> {
  try {
    await Promise.all([document.fonts.load('900 64px "Varela Round"'), document.fonts.load('700 28px Rubik')]);
  } catch {
    // system fonts are fine
  }
}

function pageFrame(title: string, hint: string): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const [c, ctx] = canvas(PAGE_W, PAGE_H);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.fillStyle = INK;
  ctx.font = '900 64px "Varela Round", Rubik, sans-serif';
  ctx.fillText(title, PAGE_W / 2, 120);
  ctx.font = '700 30px Rubik, sans-serif';
  ctx.fillStyle = '#4b5563';
  ctx.fillText(hint, PAGE_W / 2, 180);
  // friendly rounded border
  ctx.strokeStyle = INK;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(40, 40, PAGE_W - 80, PAGE_H - 80, 40);
  ctx.stroke();
  ctx.font = '700 24px Rubik, sans-serif';
  ctx.fillStyle = '#9ca3af';
  ctx.fillText('✨ נוצר במעבדת גיבורי-העל ✨', PAGE_W / 2, PAGE_H - 70);
  return [c, ctx];
}

const ART_X = (PAGE_W - ART) / 2;
const ART_Y = 260;

/** Only the line art on a transparent square (used for on-screen coloring). */
export async function coloringSheet(hero: Hero, size = 1024): Promise<string> {
  const art = await heroLineArt(hero);
  const [c, ctx] = canvas(size, size);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, size, size);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(inkCanvas(art.lines, '#000000'), 0, 0, size, size);
  return c.toDataURL('image/png');
}

export async function coloringPage(hero: Hero): Promise<string> {
  const [art] = await Promise.all([heroLineArt(hero), ensureFonts()]);
  const [c, ctx] = pageFrame(`🖍️ צבעו את ${hero.name}!`, 'בחרו צבעים שמחים ותנו לגיבור לזהור');
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(inkCanvas(art.lines, '#000000'), ART_X, ART_Y, ART, ART);
  return c.toDataURL('image/png');
}

/** Simple rounded fallback outline when no silhouette was found. */
function fallbackDots(count: number): Point[] {
  return Array.from({ length: count }, (_, i) => {
    const t = (i / count) * Math.PI * 2 - Math.PI / 2;
    return { x: WORK / 2 + Math.cos(t) * WORK * 0.36, y: WORK / 2 + Math.sin(t) * WORK * 0.4 };
  });
}

export interface DotPage {
  url: string;
  dots: number;
}

export async function dotToDotPage(hero: Hero, level: DotLevel): Promise<DotPage> {
  const [art] = await Promise.all([heroLineArt(hero), ensureFonts()]);
  const target = DOT_COUNTS[level];
  const mask = art.mask;
  const shape = mask ? smoothShape(mask, WORK) : null;
  const dots = shape ? dotsAlongContour(traceContour(shape, WORK), target, WORK) : fallbackDots(target);
  const [c, ctx] = pageFrame(`✏️ חברו את הנקודות – ${hero.name}`, 'מתחילים ב-1 ⭐ ממשיכים לפי המספרים, ובסוף חוזרים ל-1');

  // Inner details lightly (outline removed) so the child draws the outline and recognises the hero.
  if (mask) {
    const inner = erode(mask, WORK, 6);
    const details = art.lines.map((v, i) => (v && inner[i] ? 1 : 0));
    ctx.globalAlpha = 0.28;
    ctx.drawImage(inkCanvas(details, INK), ART_X, ART_Y, ART, ART);
    ctx.globalAlpha = 1;
  }

  const scale = ART / WORK;
  const safeMask = shape ?? new Uint8Array(WORK * WORK);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  dots.forEach((p, i) => {
    const x = ART_X + p.x * scale;
    const y = ART_Y + p.y * scale;
    const n = outwardNormal(dots, i, safeMask, WORK);
    const first = i === 0;
    ctx.fillStyle = first ? '#16a34a' : INK;
    ctx.beginPath();
    ctx.arc(x, y, first ? 11 : 7, 0, Math.PI * 2);
    ctx.fill();
    const label = first ? '⭐1' : String(i + 1);
    ctx.font = `${first ? 900 : 700} ${dots.length > 40 ? 22 : 26}px Rubik, sans-serif`;
    const lx = x + n.x * 26;
    const ly = y + n.y * 26;
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#fff';
    ctx.strokeText(label, lx, ly);
    ctx.fillStyle = first ? '#16a34a' : INK;
    ctx.fillText(label, lx, ly);
  });
  return { url: c.toDataURL('image/png'), dots: dots.length };
}
