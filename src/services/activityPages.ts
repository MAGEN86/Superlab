import type { Hero } from '../types/hero';
import { getLiveProvider } from './aiService';
import { inkBounds, lineArtFromImage, type Rgba } from './lineArt';
import { heroArtInput } from './mock/heroArt';
import { renderHeroCutout } from './mock/heroImage';
import { buildColoringPrompt, NEGATIVE_PROMPT } from './promptBuilder';
import { isRasterDataUrl, type LiveProvider } from './providers/types';

/**
 * Printable coloring page made from a hero.
 * Line art comes from the AI (when live images are on) or is traced in the browser from the hero picture,
 * then cleaned up: bold lines, no specks, no tiny holes. Pages are rebuilt on demand (not stored).
 */

/** Processing resolution (square). High enough for crisp printed lines. */
const RES = 1024;
/** A4 portrait at ~150 dpi. */
const PAGE_W = 1240;
const PAGE_H = 1754;
const ART = 1100;
const INK = '#1e1b4b';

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

/** Draws the picture centred with a small margin, on white paper or transparent. */
async function rgbaOf(url: string, paper: boolean): Promise<Rgba> {
  const img = await loadImage(url);
  const [, ctx] = canvas(RES, RES);
  if (paper) {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, RES, RES);
  }
  const box = RES * 0.94;
  const scale = Math.min(box / img.naturalWidth, box / img.naturalHeight);
  const w = img.naturalWidth * scale;
  const h = img.naturalHeight * scale;
  ctx.drawImage(img, (RES - w) / 2, (RES - h) / 2, w, h);
  return { data: ctx.getImageData(0, 0, RES, RES).data, size: RES };
}

const cache = new Map<string, Promise<Uint8Array>>();

async function buildLineArt(hero: Hero, provider: LiveProvider | null): Promise<Uint8Array> {
  if (provider?.canGenerateImages) {
    try {
      const url = await provider.generateImage({
        prompt: buildColoringPrompt(hero.characterBible),
        negativePrompt: `${NEGATIVE_PROMPT}, color, shading, gray tones, hatching, thin sketchy lines, tiny details, background scenery`,
        aspectRatio: '1:1',
        referenceImage: isRasterDataUrl(hero.imageUrl) ? hero.imageUrl : undefined,
      });
      return lineArtFromImage(await rgbaOf(url, true), { isLineArt: true });
    } catch {
      // fall through to the in-browser tracing
    }
  }
  // Mock heroes: trace the transparent "sticker" (no background) – outlines of the hero only.
  const isMockArt = !isRasterDataUrl(hero.imageUrl);
  const image = isMockArt ? await rgbaOf(renderHeroCutout(heroArtInput(hero, hero.variant)), false) : await rgbaOf(hero.imageUrl, true);
  return lineArtFromImage(image, { limit: isMockArt ? 20 : 40 });
}

/** Black line art of the hero (1 = ink, RES × RES). One AI drawing per hero per session. */
export function heroLineArt(hero: Hero, provider: LiveProvider | null = getLiveProvider()): Promise<Uint8Array> {
  const key = `${hero.id}|${hero.variant}|${hero.updatedAt}`;
  let pending = cache.get(key);
  if (!pending) {
    pending = buildLineArt(hero, provider);
    cache.set(key, pending);
    pending.catch(() => cache.delete(key));
  }
  return pending;
}

/** Draws the line art so the drawing itself fills the target box (empty margins cropped away). */
function drawInk(target: CanvasRenderingContext2D, lines: Uint8Array, x: number, y: number, side: number): void {
  const [c, ctx] = canvas(RES, RES);
  const img = ctx.createImageData(RES, RES);
  for (let i = 0; i < lines.length; i++) if (lines[i]) img.data.set([0, 0, 0, 255], i * 4);
  ctx.putImageData(img, 0, 0);
  const box = inkBounds(lines, RES, Math.round(RES * 0.03)) ?? { x: 0, y: 0, side: RES };
  target.imageSmoothingEnabled = true;
  target.imageSmoothingQuality = 'high';
  target.drawImage(c, box.x, box.y, box.side, box.side, x, y, side, side);
}

async function ensureFonts(): Promise<void> {
  try {
    await Promise.all([document.fonts.load('900 64px "Varela Round"'), document.fonts.load('700 28px Rubik')]);
  } catch {
    // system fonts are fine
  }
}

/** Only the line art on white (used for on-screen coloring). */
export async function coloringSheet(hero: Hero, size = RES): Promise<string> {
  const lines = await heroLineArt(hero);
  const [c, ctx] = canvas(size, size);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, size, size);
  drawInk(ctx, lines, 0, 0, size);
  return c.toDataURL('image/png');
}

/** Printable A4 page: title, big bold drawing centred on the page, friendly frame. */
export async function coloringPage(hero: Hero): Promise<string> {
  const [lines] = await Promise.all([heroLineArt(hero), ensureFonts()]);
  const [c, ctx] = canvas(PAGE_W, PAGE_H);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.fillStyle = INK;
  ctx.font = '900 64px "Varela Round", Rubik, sans-serif';
  ctx.fillText(`🖍️ צבעו את ${hero.name}!`, PAGE_W / 2, 140);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(40, 40, PAGE_W - 80, PAGE_H - 80, 40);
  ctx.stroke();
  ctx.font = '700 24px Rubik, sans-serif';
  ctx.fillStyle = '#9ca3af';
  ctx.fillText('✨ נוצר במעבדת גיבורי-העל ✨', PAGE_W / 2, PAGE_H - 70);
  const top = 200 + (PAGE_H - 200 - 110 - ART) / 2;
  drawInk(ctx, lines, (PAGE_W - ART) / 2, top, ART);
  return c.toDataURL('image/png');
}
