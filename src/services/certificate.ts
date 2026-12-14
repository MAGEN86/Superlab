import { isRtl, translate, type Lang } from '../i18n';
import type { Hero } from '../types/hero';
import type { KidProfile } from '../types/profile';
import { A4_PT, createPdf } from './pdf';
import { loadImage, wrap } from './share';

/**
 * 🏅 "התעודה שלי" – a printable lab certificate for the child: their nickname and emoji ("הפרופיל שלי"), how many heroes
 * and books they made, the newest heroes, the date and Professor Owlie's signature. A4 landscape, drawn on a canvas with
 * the app's fonts (Hebrew shaping by the browser), in the APP language. Free – no AI, no credits.
 */

export interface CertificateCounts {
  heroes: number;
  books: number;
}

export interface CertificateText {
  title: string;
  givenTo: string;
  name: string;
  body: string;
  date: string;
  dateLabel: string;
  signer: string;
  signerRole: string;
}

/** Hebrew "ו" before a word, "ו-" before a number ("וספר אחד", "ו-3 ספרים"). */
const and = (lang: Lang, phrase: string) => (lang === 'en' ? ` and ${phrase}` : /^\d/.test(phrase) ? ` ו-${phrase}` : ` ו${phrase}`);

/** The certificate's words (pure, tested). `name` must already be the child's nickname. */
export function certificateText(profile: KidProfile, counts: CertificateCounts, lang: Lang, now = new Date()): CertificateText {
  const g = profile.gender === 'girl' ? 'Girl' : profile.gender === 'boy' ? 'Boy' : '';
  const tr = (key: Parameters<typeof translate>[1], vars?: Record<string, string | number>) => translate(lang, key, vars);
  const heroes = counts.heroes === 1 ? tr('cert.heroesOne') : tr('cert.heroesMany', { count: counts.heroes });
  const books = counts.books === 1 ? tr('cert.booksOne') : tr('cert.booksMany', { count: counts.books });
  let body: string;
  if (counts.heroes === 0) body = tr(`cert.joined${g}` as 'cert.joined');
  else if (g) body = tr(`cert.made${g}` as 'cert.madeGirl', { heroes }) + (counts.books > 0 ? tr(`cert.wrote${g}` as 'cert.wroteGirl', { books }) : '') + tr('cert.end');
  else body = tr('cert.made', { heroes: heroes + (counts.books > 0 ? and(lang, books) : '') });
  return {
    title: tr(`cert.title${g}` as 'cert.title'),
    givenTo: tr('cert.givenTo'),
    name: profile.name ?? '',
    body,
    date: now.toLocaleDateString(lang === 'en' ? 'en-GB' : 'he-IL', { day: 'numeric', month: 'long', year: 'numeric' }),
    dateLabel: tr('cert.date'),
    signer: tr('cert.signer'),
    signerRole: tr('cert.signerRole'),
  };
}

/* ---------- drawing ---------- */

const W = 1754; // A4 landscape at 150 dpi
const H = 1240;
const INK = '#1e1b4b';
const PURPLE = '#7c3aed';
const GOLD = '#f59e0b';
const DISPLAY = '"Varela Round", Rubik, Arial, sans-serif';
const BODY = 'Rubik, Arial, sans-serif';

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function star(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string, points = 5, inner = 0.45) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const rad = i % 2 ? r * inner : r;
    const a = (Math.PI / points) * i - Math.PI / 2;
    ctx.lineTo(cx + rad * Math.cos(a), cy + rad * Math.sin(a));
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

/** Biggest font size (down to `min`) at which the text fits `width`. */
function fit(ctx: CanvasRenderingContext2D, text: string, font: (size: number) => string, start: number, min: number, width: number): number {
  let size = start;
  for (; size > min; size -= 4) {
    ctx.font = font(size);
    if (ctx.measureText(text).width <= width) break;
  }
  ctx.font = font(size);
  return size;
}

async function loadFonts() {
  try {
    await Promise.all([document.fonts.load(`40px "Varela Round"`, 'אבג'), document.fonts.load(`700 40px Rubik`, 'אבג'), document.fonts.load(`500 40px Rubik`, 'אבג')]);
  } catch {
    // system fonts are fine too
  }
}

/** The certificate on a canvas. `heroes` = the newest heroes (up to 3 are shown). */
export async function drawCertificate(text: CertificateText, emoji: string, heroes: readonly Hero[], lang: Lang): Promise<HTMLCanvasElement> {
  await loadFonts();
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas not supported');
  const rtl = isRtl(lang);
  ctx.direction = rtl ? 'rtl' : 'ltr';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  // paper + frames: a thick purple frame, a thin gold line inside it, gold stars in the corners
  ctx.fillStyle = '#fffbeb';
  ctx.fillRect(0, 0, W, H);
  ctx.lineWidth = 22;
  ctx.strokeStyle = PURPLE;
  roundRect(ctx, 40, 40, W - 80, H - 80, 36);
  ctx.stroke();
  ctx.lineWidth = 5;
  ctx.strokeStyle = GOLD;
  roundRect(ctx, 76, 76, W - 152, H - 152, 24);
  ctx.stroke();
  for (const [x, y] of [
    [76, 76],
    [W - 76, 76],
    [76, H - 76],
    [W - 76, H - 76],
  ])
    star(ctx, x, y, 34, GOLD);
  [
    [0.075, 0.2, 16],
    [0.925, 0.2, 20],
    [0.075, 0.56, 12],
    [0.925, 0.58, 14],
    [0.11, 0.38, 9],
    [0.89, 0.4, 10],
  ].forEach(([x, y, r], i) => star(ctx, x * W, y * H, r, i % 2 ? '#f9a8d4' : '#fcd34d'));

  // the lab's name and the title
  ctx.fillStyle = PURPLE;
  ctx.font = `700 38px ${BODY}`;
  ctx.fillText(`🧪 ${translate(lang, 'app.title')} 🧪`, W / 2, 170);
  ctx.fillStyle = INK;
  fit(ctx, text.title, (s) => `${s}px ${DISPLAY}`, 104, 60, W - 420);
  ctx.fillText(text.title, W / 2, 290);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(W / 2 - 260, 325);
  ctx.lineTo(W / 2 + 260, 325);
  ctx.stroke();
  star(ctx, W / 2, 325, 18, GOLD);

  ctx.fillStyle = INK;
  ctx.font = `500 40px ${BODY}`;
  ctx.fillText(text.givenTo, W / 2, 400);

  // the child's emoji in a gold ring, then the nickname
  ctx.fillStyle = '#ede9fe';
  ctx.beginPath();
  ctx.arc(W / 2, 500, 72, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = GOLD;
  ctx.stroke();
  ctx.font = '84px sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = INK;
  ctx.fillText(emoji, W / 2, 506);
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = PURPLE;
  fit(ctx, text.name, (s) => `${s}px ${DISPLAY}`, 120, 56, W - 520);
  ctx.fillText(text.name, W / 2, 690);

  // what they did
  ctx.fillStyle = INK;
  // one line when it fits (a smaller font first), else two lines
  const bodySize = fit(ctx, text.body, (s) => `700 ${s}px ${BODY}`, 46, 34, W - 360);
  const bodyLines = wrap(ctx, text.body, W - 360).slice(0, 2);
  bodyLines.forEach((line, i) => ctx.fillText(line, W / 2, 770 + i * bodySize * 1.3));

  // the newest heroes in round pictures
  const shown = heroes.slice(0, 3);
  const r = bodyLines.length > 1 ? 54 : 62;
  const gap = 30;
  const rowW = shown.length * 2 * r + (shown.length - 1) * gap;
  for (const [i, hero] of shown.entries()) {
    // RTL: the newest hero on the right
    const slot = rtl ? shown.length - 1 - i : i;
    const cx = (W - rowW) / 2 + r + slot * (2 * r + gap);
    const cy = bodyLines.length > 1 ? 905 : 880;
    try {
      const img = await loadImage(hero.imageUrl);
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(img, cx - r, cy - r, 2 * r, 2 * r);
      ctx.restore();
    } catch {
      continue;
    }
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.strokeStyle = PURPLE;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
    ctx.stroke();
  }

  // bottom: the date on the start side, the owl's signature on the end side, a gold seal in the middle
  const startX = rtl ? W - 360 : 360;
  const endX = rtl ? 360 : W - 360;
  const lineY = 1085;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  for (const x of [startX, endX]) {
    ctx.beginPath();
    ctx.moveTo(x - 190, lineY);
    ctx.lineTo(x + 190, lineY);
    ctx.stroke();
  }
  ctx.fillStyle = INK;
  ctx.font = `700 40px ${BODY}`;
  ctx.fillText(text.date, startX, lineY - 18);
  ctx.font = `italic 52px ${DISPLAY}`;
  ctx.fillStyle = PURPLE;
  ctx.fillText(`🦉 ${text.signer}`, endX, lineY - 16);
  ctx.fillStyle = 'rgb(30 27 75 / 0.7)';
  ctx.font = `500 30px ${BODY}`;
  ctx.fillText(text.dateLabel, startX, lineY + 42);
  ctx.fillText(text.signerRole, endX, lineY + 42);

  star(ctx, W / 2, 1080, 78, GOLD, 16, 0.82);
  ctx.fillStyle = '#fde68a';
  ctx.beginPath();
  ctx.arc(W / 2, 1080, 52, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = '54px sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('🏅', W / 2, 1085);
  ctx.textBaseline = 'alphabetic';
  return canvas;
}

/** The certificate as a PNG (preview, print, share). */
export const certificateImage = (canvas: HTMLCanvasElement): string => canvas.toDataURL('image/png');

/** The certificate as a one-page A4 landscape PDF (for saving). */
export async function certificatePdf(canvas: HTMLCanvasElement, title: string, lang: Lang): Promise<Blob> {
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/jpeg', 0.92));
  const jpeg = new Uint8Array(await blob.arrayBuffer());
  return createPdf([{ jpeg, width: canvas.width, height: canvas.height }], { pageWidth: A4_PT.height, pageHeight: A4_PT.width, title, lang, rtl: isRtl(lang) });
}
