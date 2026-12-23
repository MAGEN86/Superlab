import { LANG_DIR, translate, type Lang } from '../i18n';
import type { Hero, Story, StoryPage } from '../types/hero';
import { createPdf, type PdfImagePage } from './pdf';
import { loadImage, wrap } from './share';
import { createRng } from './random';
import { endPageTexts, storyWithNiqqud } from './storyNiqqud';
import { heroNames } from './storyService';

/**
 * The story as a printable A4 picture book (PDF): cover → one page per story page (picture + text) → "הסוף".
 * Each page is drawn on a canvas with the app's own Hebrew fonts (the browser does the RTL shaping),
 * saved as JPEG and placed full-page in the tiny PDF writer (pdf.ts). Loaded lazily (download.ts).
 */

export type BookSheet =
  | { kind: 'cover' }
  | { kind: 'page'; page: StoryPage; total: number }
  | { kind: 'end' };

/** The book's sheets in order (pure, tested): cover + every story page + end page. */
export function bookSheets(story: Story): BookSheet[] {
  const pages = [...story.pages].sort((a, b) => a.pageNumber - b.pageNumber);
  return [{ kind: 'cover' }, ...pages.map((page) => ({ kind: 'page' as const, page, total: pages.length })), { kind: 'end' }];
}

export interface BookContext {
  story: Story;
  hero: Hero;
  friend?: Hero | null;
}

export type SheetRenderer = (sheet: BookSheet, book: BookContext) => Promise<PdfImagePage>;

/** Builds the PDF; `render` draws one sheet (the canvas one in the app, a fake one in tests). */
export async function buildStoryPdf(book: BookContext, render: SheetRenderer = renderSheet): Promise<Blob> {
  const pages: PdfImagePage[] = [];
  // Every Hebrew book is printed with niqqud (the PDF's own title stays plain, like the file name).
  const shown = { ...book, story: await storyWithNiqqud(book.story, book.hero) };
  for (const sheet of bookSheets(shown.story)) pages.push(await render(sheet, shown));
  const lang = bookLang(book);
  return createPdf(pages, { title: book.story.title, lang, rtl: LANG_DIR[lang] === 'rtl' });
}

/* ---------------- canvas drawing (browser only) ---------------- */

const DPI = 150;
const W = Math.round((210 / 25.4) * DPI); // 1240
const H = Math.round((297 / 25.4) * DPI); // 1754
const mm = (v: number) => (v / 25.4) * DPI;
const pt = (v: number) => (v / 72) * DPI;

const INK = '#1e1b4b';
const PURPLE = '#7c3aed';
const PINK = '#ec4899';
const STAR_COLORS = ['#facc15', PINK, '#38bdf8', '#22c55e', '#fb923c'];
const DISPLAY = '"Varela Round", Rubik, Arial, sans-serif';
const BODY = 'Rubik, Arial, sans-serif';

async function loadFonts(): Promise<void> {
  try {
    await Promise.all([
      document.fonts.load(`40px "Varela Round"`, 'אבג'),
      document.fonts.load(`700 40px Rubik`, 'אבג'),
      document.fonts.load(`800 40px Rubik`, 'אבג'),
    ]);
  } catch {
    // system fonts are fine too
  }
}

/** The book's language (texts + direction of the printed pages). */
const bookLang = (book: BookContext): Lang => book.story.lang ?? 'he';

function newCanvas(lang: Lang = 'he'): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas not available');
  ctx.direction = LANG_DIR[lang];
  ctx.drawImage(paper(), 0, 0);
  return [canvas, ctx];
}

/* ---------------- cream "paper" background ---------------- */

const PAPER = '#fbf5e6';
const PAPER_SEED = 0x5eed;

export interface PaperMark {
  kind: 'blot' | 'fiber';
  x: number;
  y: number;
  /** blot: radius; fiber: length. */
  size: number;
  angle: number;
  bend: number;
  alpha: number;
  dark: boolean;
}

/**
 * The paper's texture as a list of marks (pure, seeded – the same every time, tested): a few very soft
 * large blots (gentle mottling) and short faint fibers. No per-pixel noise: smooth shapes keep the JPEGs
 * small, and the low alpha keeps the page light for home printers.
 */
export function paperMarks(width: number, height: number, seed = PAPER_SEED): PaperMark[] {
  const rng = createRng(seed);
  const marks: PaperMark[] = [];
  for (let i = 0; i < 26; i++) {
    marks.push({ kind: 'blot', x: rng() * width, y: rng() * height, size: width * (0.12 + rng() * 0.22), angle: 0, bend: 0, alpha: 0.025 + rng() * 0.035, dark: rng() < 0.6 });
  }
  for (let i = 0; i < 520; i++) {
    marks.push({
      kind: 'fiber',
      x: rng() * width,
      y: rng() * height,
      size: width * (0.008 + rng() * 0.03),
      angle: rng() * Math.PI,
      bend: (rng() - 0.5) * 0.8,
      alpha: 0.05 + rng() * 0.08,
      dark: rng() < 0.75,
    });
  }
  return marks;
}

let paperCache: HTMLCanvasElement | null = null;

/** The paper, drawn once and reused for every page. */
function paper(): HTMLCanvasElement {
  if (paperCache) return paperCache;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas not available');
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);
  ctx.lineCap = 'round';
  for (const m of paperMarks(W, H)) {
    const tone = m.dark ? '150 120 70' : '255 255 250';
    if (m.kind === 'blot') {
      const g = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.size);
      g.addColorStop(0, `rgb(${tone} / ${m.alpha})`);
      g.addColorStop(1, `rgb(${tone} / 0)`);
      ctx.fillStyle = g;
      ctx.fillRect(m.x - m.size, m.y - m.size, 2 * m.size, 2 * m.size);
    } else {
      const dx = (Math.cos(m.angle) * m.size) / 2;
      const dy = (Math.sin(m.angle) * m.size) / 2;
      ctx.beginPath();
      ctx.moveTo(m.x - dx, m.y - dy);
      ctx.quadraticCurveTo(m.x - dy * m.bend, m.y + dx * m.bend, m.x + dx, m.y + dy);
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = `rgb(${tone} / ${m.alpha})`;
      ctx.stroke();
    }
  }
  paperCache = canvas;
  return canvas;
}

async function toPage(canvas: HTMLCanvasElement): Promise<PdfImagePage> {
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/jpeg', 0.9),
  );
  return { jpeg: new Uint8Array(await blob.arrayBuffer()), width: canvas.width, height: canvas.height };
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function star(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 ? r * 0.45 : r;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

/** Thin rounded frame with a star in each corner – printer-friendly (mostly white). */
function frame(ctx: CanvasRenderingContext2D) {
  const m = mm(9);
  ctx.save();
  ctx.lineWidth = mm(0.8);
  ctx.strokeStyle = 'rgb(124 58 237 / 0.35)';
  roundRect(ctx, m, m, W - 2 * m, H - 2 * m, mm(6));
  ctx.stroke();
  const corners = [
    [m, m],
    [W - m, m],
    [m, H - m],
    [W - m, H - m],
  ];
  corners.forEach(([x, y], i) => star(ctx, x, y, mm(4), STAR_COLORS[i]));
  ctx.restore();
}

/** Draws an image "contain" into a box (keeps its shape), with rounded corners and an ink border. */
function framedPicture(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  ctx.save();
  roundRect(ctx, x, y, w, h, mm(5));
  ctx.clip();
  ctx.drawImage(img, x, y, w, h);
  ctx.restore();
  ctx.lineWidth = mm(0.9);
  ctx.strokeStyle = 'rgb(30 27 75 / 0.85)';
  roundRect(ctx, x, y, w, h, mm(5));
  ctx.stroke();
}

/** Round picture (object-cover) with a white ring. */
function roundPicture(ctx: CanvasRenderingContext2D, img: HTMLImageElement, cx: number, cy: number, r: number, ring = '#ffffff') {
  const side = Math.min(img.naturalWidth, img.naturalHeight);
  const sx = (img.naturalWidth - side) / 2;
  const sy = (img.naturalHeight - side) / 2;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(img, sx, sy, side, side, cx - r, cy - r, 2 * r, 2 * r);
  ctx.restore();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.lineWidth = mm(2);
  ctx.strokeStyle = ring;
  ctx.stroke();
}

function centerText(ctx: CanvasRenderingContext2D, text: string, y: number) {
  ctx.textAlign = 'center';
  ctx.fillText(text, W / 2, y);
}

async function heroPictures(book: BookContext): Promise<HTMLImageElement[]> {
  const urls = [book.hero.imageUrl, ...(book.story.friend && book.friend ? [book.friend.imageUrl] : [])];
  return Promise.all(urls.map(loadImage));
}

function pictureRow(ctx: CanvasRenderingContext2D, imgs: HTMLImageElement[], cy: number, r: number, ring: string) {
  if (imgs.length === 2) {
    // RTL: the main hero on the right, overlapping the friend a little
    roundPicture(ctx, imgs[1], W / 2 - r * 0.82, cy, r, ring);
    roundPicture(ctx, imgs[0], W / 2 + r * 0.82, cy, r, ring);
  } else roundPicture(ctx, imgs[0], W / 2, cy, r, ring);
}

async function drawCover(book: BookContext): Promise<HTMLCanvasElement> {
  const lang = bookLang(book);
  const [canvas, ctx] = newCanvas(lang);
  const imgs = await heroPictures(book);
  const m = mm(9);
  const bg = ctx.createLinearGradient(m, m, W - m, H - m);
  bg.addColorStop(0, PURPLE);
  bg.addColorStop(0.55, '#6d28d9');
  bg.addColorStop(1, PINK);
  ctx.fillStyle = bg;
  roundRect(ctx, m, m, W - 2 * m, H - 2 * m, mm(8));
  ctx.fill();

  // sprinkled stars
  const sprinkle: [number, number, number][] = [
    [0.12, 0.08, 5], [0.88, 0.1, 4], [0.08, 0.5, 3], [0.92, 0.46, 5], [0.15, 0.9, 4], [0.86, 0.92, 3], [0.5, 0.05, 3],
  ];
  sprinkle.forEach(([x, y, r], i) => star(ctx, x * W, y * H, mm(r), i % 2 ? 'rgb(255 255 255 / 0.55)' : '#facc15'));

  ctx.fillStyle = '#ffffff';
  // badge
  ctx.font = `700 ${pt(15)}px ${BODY}`;
  const badge = translate(lang, 'book.illustrated');
  const bw = ctx.measureText(badge).width + mm(14);
  ctx.fillStyle = 'rgb(255 255 255 / 0.22)';
  roundRect(ctx, (W - bw) / 2, mm(30), bw, mm(13), mm(6.5));
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';
  centerText(ctx, badge, mm(36.5));
  ctx.textBaseline = 'alphabetic';

  // title (shrinks for long titles)
  let size = pt(44);
  let lines: string[] = [];
  for (; size > pt(26); size -= pt(2)) {
    ctx.font = `${size}px ${DISPLAY}`;
    lines = wrap(ctx, book.story.title, W - mm(50));
    if (lines.length <= 3) break;
  }
  ctx.shadowColor = 'rgb(30 27 75 / 0.35)';
  ctx.shadowBlur = mm(2);
  ctx.shadowOffsetY = mm(0.8);
  const lineH = size * 1.25;
  const titleTop = mm(62) + size;
  lines.slice(0, 4).forEach((line, i) => centerText(ctx, line, titleTop + i * lineH));
  ctx.shadowColor = 'transparent';

  // hero picture(s)
  const r = imgs.length === 2 ? mm(48) : mm(62);
  const picCy = Math.max(titleTop + lines.length * lineH + mm(8) + r, H * 0.52);
  ctx.shadowColor = 'rgb(30 27 75 / 0.4)';
  ctx.shadowBlur = mm(5);
  pictureRow(ctx, imgs, picCy, r, '#ffffff');
  ctx.shadowColor = 'transparent';

  const names = heroNames(book.story, book.hero);
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${pt(20)}px ${BODY}`;
  const label = book.story.friend ? translate(lang, 'book.heroesOf', { names }) : translate(lang, 'book.heroOf', { name: names });
  const labelLines = wrap(ctx, label, W - mm(50)).slice(0, 2);
  labelLines.forEach((line, i) => centerText(ctx, line, picCy + r + mm(22) + i * pt(28)));
  if (book.story.author) {
    // "מאת …" – the child's nickname from their profile, in gold under the heroes' names
    ctx.font = `700 ${pt(16)}px ${BODY}`;
    ctx.fillStyle = '#facc15';
    centerText(ctx, `✍️ ${translate(lang, 'book.by', { name: book.story.author })}`, picCy + r + mm(22) + labelLines.length * pt(28) + mm(2));
  }

  ctx.font = `500 ${pt(13)}px ${BODY}`;
  ctx.fillStyle = 'rgb(255 255 255 / 0.85)';
  centerText(ctx, translate(lang, 'book.madeIn'), H - mm(22));
  return canvas;
}

async function drawStoryPage(page: StoryPage, total: number, lang: Lang = 'he'): Promise<HTMLCanvasElement> {
  const [canvas, ctx] = newCanvas(lang);
  frame(ctx);
  const img = await loadImage(page.imageUrl);
  const side = mm(20);
  const top = mm(20);
  const bottom = mm(24);
  const contentW = W - 2 * side;
  const gap = mm(9);

  // Big, easy-to-read text: the biggest size that still leaves the picture (almost) its full size.
  const aspect = (img.naturalWidth || 1) / (img.naturalHeight || 1);
  const avail = H - top - bottom;
  const fullPicH = contentW / aspect;
  const fit = (size: number) => {
    ctx.font = `${size}px ${DISPLAY}`; // the last fit() leaves the chosen font set
    const lines = wrap(ctx, page.text, contentW - mm(6));
    const lineH = size * 1.7;
    return { size, lines, lineH, picH: Math.min(fullPicH, avail - gap - lines.length * lineH) };
  };
  let layout = fit(pt(24));
  while (layout.picH < Math.min(fullPicH, contentW * 0.8) && layout.size > pt(12)) layout = fit(layout.size - pt(1));
  const { lines, lineH, picH } = layout;
  const picW = picH * aspect;
  const blockH = lines.length * lineH;
  // Picture + text as one group, centered on the page (wide pictures leave no big empty gap).
  const groupTop = top + Math.max(0, (avail - picH - gap - blockH) / 2);
  framedPicture(ctx, img, (W - picW) / 2, groupTop, picW, picH);

  // Text: aligned to the start of the book's language (right in Hebrew, left in English), under the picture.
  const firstBaseline = groupTop + picH + gap + lineH * 0.72;
  const rtl = LANG_DIR[lang] === 'rtl';
  ctx.fillStyle = INK;
  ctx.textAlign = rtl ? 'right' : 'left';
  lines.forEach((line, i) => ctx.fillText(line, rtl ? W - side - mm(3) : side + mm(3), firstBaseline + i * lineH));

  ctx.font = `700 ${pt(12)}px ${BODY}`;
  ctx.fillStyle = 'rgb(30 27 75 / 0.45)';
  centerText(ctx, `${page.pageNumber} / ${total}`, H - mm(14));
  return canvas;
}

async function drawEnd(book: BookContext): Promise<HTMLCanvasElement> {
  const lang = bookLang(book);
  const [canvas, ctx] = newCanvas(lang);
  frame(ctx);
  const imgs = await heroPictures(book);
  const texts = endPageTexts(book.story, book.hero);

  ctx.fillStyle = PURPLE;
  ctx.font = `${pt(80)}px ${DISPLAY}`;
  centerText(ctx, texts.end, H * 0.3);
  ctx.font = `${pt(60)}px ${BODY}`;
  centerText(ctx, '🎉', H * 0.3 + pt(95));

  const r = imgs.length === 2 ? mm(30) : mm(36);
  pictureRow(ctx, imgs, H * 0.62, r, PURPLE);

  ctx.fillStyle = INK;
  ctx.font = `700 ${pt(24)}px ${BODY}`;
  wrap(ctx, texts.wellDone, W - mm(50))
    .slice(0, 2)
    .forEach((line, i) => centerText(ctx, line, H * 0.62 + r + mm(22) + i * pt(32)));

  ctx.font = `500 ${pt(13)}px ${BODY}`;
  ctx.fillStyle = 'rgb(30 27 75 / 0.55)';
  centerText(ctx, translate(lang, 'book.madeIn'), H - mm(22));
  return canvas;
}

export async function renderSheet(sheet: BookSheet, book: BookContext): Promise<PdfImagePage> {
  await loadFonts();
  const canvas =
    sheet.kind === 'cover' ? await drawCover(book) : sheet.kind === 'page' ? await drawStoryPage(sheet.page, sheet.total, bookLang(book)) : await drawEnd(book);
  return toPage(canvas);
}
