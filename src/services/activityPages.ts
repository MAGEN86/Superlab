import { isRtl, t } from '../i18n';
import type { Hero } from '../types/hero';
import { getLiveProvider } from './aiService';
import { inkRect, lineArtFromImage, type Rgba } from './lineArt';
import { heroArtInput } from './mock/heroArt';
import { renderHeroCutout } from './mock/heroImage';
import { buildColoringPrompt, NEGATIVE_PROMPT } from './promptBuilder';
import { isRasterDataUrl, type LiveProvider } from './providers/types';
import { creditsMissing } from './appConfig';
import { loadColoring, saveColoring } from './storage';

/**
 * Printable coloring page made from a hero (see .claude/skills/coloring-page): the AI converts the hero
 * picture itself into clean line art (same composition and details). Without AI the hero is traced in the
 * browser and simple scene doodles are drawn around it. The page has a rounded frame with "דף צביעה" labels
 * and outline stars; its orientation follows the drawing. Pages are rebuilt on demand (not stored).
 */

/** Processing resolution (square; a 16:9 AI picture is letterboxed inside it). */
const RES = 1024;
/** A4 at ~150 dpi (long and short side). */
const A4_LONG = 1754;
const A4_SHORT = 1240;

/** Traced AI pictures are square (portrait page); the demo scene is wide (landscape page). */
const sheetSize = (art: LineArt) => (art.fromAi ? { width: 1024, height: 1024 } : { width: 1440, height: 810 });
const pageSize = (art: LineArt) => (art.fromAi ? { width: A4_SHORT, height: A4_LONG } : { width: A4_LONG, height: A4_SHORT });
const INK = '#000000';

interface LineArt {
  lines: Uint8Array;
  /** The AI drew a whole scene; otherwise only the hero is traced and the scene is drawn here. */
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

/** Draws the picture centred (contain) on white paper or transparent, RES × RES. */
async function rgbaOf(url: string, paper: boolean): Promise<Rgba> {
  const img = await loadImage(url);
  const [, ctx] = canvas(RES, RES);
  if (paper) {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, RES, RES);
  }
  const box = RES * 0.96;
  const scale = Math.min(box / img.naturalWidth, box / img.naturalHeight);
  const w = img.naturalWidth * scale;
  const h = img.naturalHeight * scale;
  ctx.drawImage(img, (RES - w) / 2, (RES - h) / 2, w, h);
  return { data: ctx.getImageData(0, 0, RES, RES).data, size: RES };
}

const cache = new Map<string, Promise<LineArt>>();

/** Ink mask → small black-on-white PNG (compresses to tens of KB). */
function linesToPng(lines: Uint8Array): string {
  const [c, ctx] = canvas(RES, RES);
  const img = ctx.createImageData(RES, RES);
  for (let i = 0; i < lines.length; i++) {
    const v = lines[i] ? 0 : 255;
    img.data.set([v, v, v, 255], i * 4);
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL('image/png');
}

async function buildLineArt(hero: Hero, provider: LiveProvider | null): Promise<LineArt> {
  // Already paid for once? Reuse the saved AI line art (free).
  const saved = loadColoring(hero.id, hero.variant);
  if (saved) {
    try {
      return { lines: lineArtFromImage(await rgbaOf(saved, true), { isLineArt: true }), fromAi: true };
    } catch {
      // corrupt entry – make a new one
    }
  }
  // No credits left → the free in-browser tracing below (the child still gets a page).
  if (provider?.canGenerateImages && creditsMissing(1) === 0) {
    try {
      // Image-to-image: the hero picture itself is traced (needs a raster picture to send).
      if (!isRasterDataUrl(hero.imageUrl)) throw new Error('no raster picture to trace');
      const url = await provider.generateImage({
        prompt: buildColoringPrompt(hero.characterBible),
        negativePrompt: `${NEGATIVE_PROMPT}, color, shading, gray tones, gradients, hatching, sketchy lines, solid black fills, frame, border`,
        aspectRatio: '1:1',
        referenceImage: hero.imageUrl,
      });
      const lines = lineArtFromImage(await rgbaOf(url, true), { isLineArt: true });
      saveColoring(hero.id, hero.variant, linesToPng(lines)); // best effort – full storage just means paying again
      return { lines, fromAi: true };
    } catch {
      // fall through to the in-browser tracing
    }
  }
  // Mock heroes: trace the transparent "sticker" (no background) – outlines of the hero only.
  const isMockArt = !isRasterDataUrl(hero.imageUrl);
  const image = isMockArt ? await rgbaOf(renderHeroCutout(heroArtInput(hero, hero.variant)), false) : await rgbaOf(hero.imageUrl, true);
  return { lines: lineArtFromImage(image, { limit: isMockArt ? 20 : 40 }), fromAi: false };
}

/** Line art of the hero (1 = ink, RES × RES). One AI drawing per hero per session. */
function heroLineArt(hero: Hero, provider: LiveProvider | null = getLiveProvider()): Promise<LineArt> {
  const key = `${hero.id}|${hero.variant}|${hero.updatedAt}`;
  let pending = cache.get(key);
  if (!pending) {
    pending = buildLineArt(hero, provider);
    cache.set(key, pending);
    pending.catch(() => cache.delete(key));
  }
  return pending;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Draws the line art cropped to the drawing and fitted (contain, centred) into `box`. */
function drawInk(target: CanvasRenderingContext2D, lines: Uint8Array, box: Box): void {
  const [c, ctx] = canvas(RES, RES);
  const img = ctx.createImageData(RES, RES);
  for (let i = 0; i < lines.length; i++) if (lines[i]) img.data.set([0, 0, 0, 255], i * 4);
  ctx.putImageData(img, 0, 0);
  const src = inkRect(lines, RES, Math.round(RES * 0.01)) ?? { x: 0, y: 0, w: RES, h: RES };
  const scale = Math.min(box.w / src.w, box.h / src.h);
  const w = src.w * scale;
  const h = src.h * scale;
  target.imageSmoothingEnabled = true;
  target.imageSmoothingQuality = 'high';
  target.drawImage(c, src.x, src.y, src.w, src.h, box.x + (box.w - w) / 2, box.y + (box.h - h) / 2, w, h);
}

/* ---------- Outline doodles for the scene (demo / traced heroes) ---------- */

export function starPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = cx + Math.cos(a) * rad;
    const y = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function cloud(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.arc(x + s * 0.35, y - s * 0.05, s * 0.35, Math.PI, Math.PI * 1.75);
  ctx.arc(x + s * 0.85, y - s * 0.3, s * 0.45, Math.PI * 1.2, Math.PI * 1.95);
  ctx.arc(x + s * 1.4, y - s * 0.05, s * 0.33, Math.PI * 1.3, 0);
  ctx.closePath();
  ctx.stroke();
}

function flower(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  // stem + leaf
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.4);
  ctx.quadraticCurveTo(x - s * 0.1, y + s * 1.1, x, y + s * 1.6);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(x + s * 0.3, y + s * 1.05, s * 0.28, s * 0.12, -0.6, 0, Math.PI * 2);
  ctx.stroke();
  // petals + smiling centre
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * s * 0.42, y + Math.sin(a) * s * 0.42, s * 0.26, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(x, y, s * 0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y + s * 0.02, s * 0.12, 0.2 * Math.PI, 0.8 * Math.PI);
  ctx.stroke();
}

function sun(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 1.3, y + Math.sin(a) * r * 1.3);
    ctx.lineTo(x + Math.cos(a) * r * 1.7, y + Math.sin(a) * r * 1.7);
    ctx.stroke();
  }
}

function grassTuft(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  ctx.beginPath();
  ctx.moveTo(x - s * 0.5, y);
  ctx.quadraticCurveTo(x - s * 0.4, y - s * 0.6, x - s * 0.6, y - s);
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + s * 0.05, y - s * 0.7, x, y - s * 1.2);
  ctx.moveTo(x + s * 0.5, y);
  ctx.quadraticCurveTo(x + s * 0.4, y - s * 0.6, x + s * 0.65, y - s);
  ctx.stroke();
}

/** A light whimsical scene around a free centre area (where the hero stands). */
function drawScene(ctx: CanvasRenderingContext2D, b: Box): void {
  const u = b.h / 800;
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.fillStyle = '#fff';
  ctx.lineWidth = 6 * u;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const X = (f: number) => b.x + b.w * f;
  const Y = (f: number) => b.y + b.h * f;
  // ground: soft hills on both sides (the hero stands in the free middle)
  ctx.beginPath();
  ctx.moveTo(b.x, Y(0.78));
  ctx.bezierCurveTo(X(0.1), Y(0.7), X(0.2), Y(0.8), X(0.3), Y(0.8));
  ctx.moveTo(X(0.7), Y(0.8));
  ctx.bezierCurveTo(X(0.8), Y(0.8), X(0.9), Y(0.7), b.x + b.w, Y(0.76));
  ctx.stroke();
  // sky
  cloud(ctx, X(0.05), Y(0.2), 150 * u);
  cloud(ctx, X(0.74), Y(0.16), 170 * u);
  cloud(ctx, X(0.2), Y(0.42), 95 * u);
  sun(ctx, X(0.9), Y(0.36), 38 * u);
  for (const [fx, fy, r] of [
    [0.32, 0.1, 26],
    [0.68, 0.34, 22],
    [0.08, 0.5, 18],
    [0.92, 0.6, 20],
    [0.3, 0.3, 16],
    [0.62, 0.08, 18],
  ] as const) {
    starPath(ctx, X(fx), Y(fy), r * u);
    ctx.stroke();
  }
  // front: flowers + grass
  flower(ctx, X(0.1), Y(0.72), 52 * u);
  flower(ctx, X(0.22), Y(0.8), 40 * u);
  flower(ctx, X(0.82), Y(0.73), 50 * u);
  flower(ctx, X(0.93), Y(0.82), 38 * u);
  for (const fx of [0.04, 0.3, 0.7, 0.98]) grassTuft(ctx, X(fx), Y(0.96), 40 * u);
  ctx.restore();
}

/** The drawing area: hero (+ scene when traced) inside box `b`. */
function drawArt(ctx: CanvasRenderingContext2D, art: LineArt, b: Box): void {
  if (art.fromAi) {
    drawInk(ctx, art.lines, b);
    return;
  }
  drawScene(ctx, b);
  // hero stands in the middle, a bit larger than the scene elements
  drawInk(ctx, art.lines, { x: b.x + b.w * 0.3, y: b.y + b.h * 0.04, w: b.w * 0.4, h: b.h * 0.94 });
}

async function ensureFonts(): Promise<void> {
  try {
    await document.fonts.load('900 48px "Varela Round"');
  } catch {
    // system fonts are fine
  }
}

export interface ColoringSheet {
  url: string;
  width: number;
  height: number;
}

/** The drawing without the page frame (on-screen coloring). */
export async function coloringSheet(hero: Hero): Promise<ColoringSheet> {
  const art = await heroLineArt(hero);
  const { width, height } = sheetSize(art);
  const [c, ctx] = canvas(width, height);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, width, height);
  drawArt(ctx, art, { x: 24, y: 24, w: width - 48, h: height - 48 });
  return { url: c.toDataURL('image/png'), width, height };
}

/** Printable A4 page (orientation follows the drawing): rounded frame, "דף צביעה" labels with outline stars, the scene inside. */
export async function coloringPage(hero: Hero): Promise<string> {
  const [art] = await Promise.all([heroLineArt(hero), ensureFonts()]);
  const { width: PAGE_W, height: PAGE_H } = pageSize(art);
  const [c, ctx] = canvas(PAGE_W, PAGE_H);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);
  const frame: Box = { x: 80, y: 80, w: PAGE_W - 160, h: PAGE_H - 160 };

  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(frame.x, frame.y, frame.w, frame.h, 32);
  ctx.stroke();

  ctx.fillStyle = INK;
  ctx.direction = isRtl() ? 'rtl' : 'ltr';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 44px "Varela Round", Rubik, sans-serif';
  const label = t('coloring.pageLabel'); // printed in the app language
  const star = (x: number, y: number, r = 20) => {
    starPath(ctx, x, y, r);
    ctx.lineWidth = 3;
    ctx.stroke();
  };
  // top: centre + both corners (with stars), bottom: the hero's name
  ctx.fillText(label, PAGE_W / 2, 42);
  ctx.fillText(label, 190, 42);
  ctx.fillText(label, PAGE_W - 190, 42);
  star(325, 42);
  star(PAGE_W - 325, 42);
  ctx.fillText(hero.name, PAGE_W / 2, PAGE_H - 40);
  // sides: rotated labels with stars above and below
  for (const [x, rot] of [
    [40, -Math.PI / 2],
    [PAGE_W - 40, Math.PI / 2],
  ] as const) {
    ctx.save();
    ctx.translate(x, PAGE_H / 2);
    ctx.rotate(rot);
    ctx.font = '900 38px "Varela Round", Rubik, sans-serif';
    ctx.fillText(label, 0, 0);
    ctx.restore();
    star(x, PAGE_H / 2 - 150, 18);
    star(x, PAGE_H / 2 + 150, 18);
  }
  // corner stars
  for (const [x, y] of [
    [40, PAGE_H - 60],
    [100, PAGE_H - 34],
    [PAGE_W - 40, PAGE_H - 60],
    [PAGE_W - 100, PAGE_H - 34],
  ] as const) {
    star(x, y, 18);
  }

  drawArt(ctx, art, { x: frame.x + 30, y: frame.y + 24, w: frame.w - 60, h: frame.h - 48 });
  return c.toDataURL('image/png');
}
