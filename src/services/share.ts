import type { Hero, Story } from '../types/hero';
import { coloringPage } from './activityPages';
import { downloadBlob, extensionFor, imageToBlob, safeFileName } from './download';

/**
 * Sharing to WhatsApp & friends.
 * Phones: the system share sheet with the image(s) + a short Hebrew message (WhatsApp sends both together).
 * No file sharing (most computers): the files are downloaded and WhatsApp Web opens with the message ready.
 */

export interface ShareFile {
  blob: Blob;
  name: string;
}

export interface SharePack {
  files: ShareFile[];
  title: string;
  text: string;
}

export type ShareResult = 'shared' | 'cancelled' | 'downloaded';

const siteLink = () => (typeof location !== 'undefined' ? location.origin : '');

/* ---------- the messages (pure, tested) ---------- */

/** Short and clean (the owner's choice): name + the two animals, one line about the lab, the link. */
export function heroShareText(hero: Hero, link = siteLink()): string {
  const [a, b] = hero.animals;
  return `🦸 הכירו את ${hero.name} – ${a.emoji} ${a.nameHe} + ${b.emoji} ${b.nameHe}!\nגיבור-העל שהמצאתי במעבדת גיבורי-העל 🧪${link ? `\n${link}` : ''}`;
}

export function coloringShareText(hero: Hero, link = siteLink()): string {
  return `🖍️ דף צביעה של ${hero.name} – גיבור-העל שהמצאתי במעבדת גיבורי-העל. להדפיס ולצבוע!${link ? `\n🧪 ${link}` : ''}`;
}

export function storyShareText(story: Story, hero: Hero, link = siteLink()): string {
  return `📖 "${story.title}" – ספר שכתבנו עם ${hero.name} במעבדת גיבורי-העל (${story.pages.length} עמודים).${link ? `\n🧪 ${link}` : ''}`;
}

/* ---------- the files ---------- */

const named = (blob: Blob, base: string): ShareFile => ({ blob, name: `${safeFileName(base)}.${extensionFor(blob.type)}` });

export async function heroSharePack(hero: Hero): Promise<SharePack> {
  return { files: [named(await imageToBlob(hero.imageUrl), hero.name)], title: hero.name, text: heroShareText(hero) };
}

export async function coloringSharePack(hero: Hero): Promise<SharePack> {
  const page = await imageToBlob(await coloringPage(hero));
  return { files: [named(page, `דף צביעה - ${hero.name}`)], title: `דף צביעה – ${hero.name}`, text: coloringShareText(hero) };
}

/** The book as pictures: a cover card + one card per page (picture with its text under it). */
export async function storySharePack(story: Story, hero: Hero): Promise<SharePack> {
  const files: ShareFile[] = [named(await coverCard(story, hero), `00 - ${story.title}`)];
  for (const page of story.pages) {
    files.push(named(await pageCard(page.imageUrl, page.text, page.pageNumber, story.pages.length), `${String(page.pageNumber).padStart(2, '0')} - עמוד ${page.pageNumber}`));
  }
  return { files, title: story.title, text: storyShareText(story, hero) };
}

/* ---------- share ---------- */

export async function shareFiles(pack: SharePack): Promise<ShareResult> {
  const files = pack.files.map((f) => new File([f.blob], f.name, { type: f.blob.type }));
  if (typeof navigator !== 'undefined' && navigator.canShare?.({ files })) {
    try {
      await navigator.share({ files, title: pack.title, text: pack.text });
      return 'shared';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled';
      // fall through to the download
    }
  }
  for (const f of pack.files) downloadBlob(f.blob, f.name);
  window.open(`https://wa.me/?text=${encodeURIComponent(pack.text)}`, '_blank', 'noopener');
  return 'downloaded';
}

/* ---------- book cards (canvas) ---------- */

const CARD_W = 1080;
const INK = '#1e1b4b';

export async function loadImage(url: string): Promise<HTMLImageElement> {
  const blob = await imageToBlob(url); // SVG → PNG first, so the canvas stays exportable
  const src = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(src), 5000);
  }
}

/** Splits Hebrew text into lines that fit `width` (word wrap). */
export function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width > width && line) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    if (line) lines.push(line);
  }
  return lines;
}

function toPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png'));
}

export async function fonts(): Promise<void> {
  try {
    await document.fonts?.ready;
  } catch {
    // system fonts are fine too
  }
}

async function pageCard(imageUrl: string, text: string, pageNumber: number, pages: number): Promise<Blob> {
  await fonts();
  const img = await loadImage(imageUrl);
  const probe = document.createElement('canvas').getContext('2d')!;
  probe.font = '600 46px Rubik, Arial, sans-serif';
  const lines = wrap(probe, text, CARD_W - 120);
  const textH = 70 + lines.length * 66 + 70;
  const canvas = document.createElement('canvas');
  canvas.width = CARD_W;
  canvas.height = CARD_W + textH;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff7ed';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, CARD_W, CARD_W);
  ctx.fillStyle = INK;
  ctx.font = probe.font;
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  lines.forEach((line, i) => ctx.fillText(line, CARD_W - 60, CARD_W + 90 + i * 66));
  ctx.font = '700 30px Rubik, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgb(30 27 75 / 0.5)';
  ctx.fillText(`${pageNumber} / ${pages}`, CARD_W / 2, canvas.height - 30);
  return toPng(canvas);
}

async function coverCard(story: Story, hero: Hero): Promise<Blob> {
  await fonts();
  const img = await loadImage(hero.imageUrl);
  const canvas = document.createElement('canvas');
  canvas.width = CARD_W;
  canvas.height = 1350;
  const ctx = canvas.getContext('2d')!;
  const bg = ctx.createLinearGradient(0, 0, 0, canvas.height);
  bg.addColorStop(0, '#7c3aed');
  bg.addColorStop(1, '#ec4899');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 64px "Varela Round", Rubik, Arial, sans-serif';
  const titleLines = wrap(ctx, story.title, CARD_W - 140).slice(0, 3);
  titleLines.forEach((line, i) => ctx.fillText(line, CARD_W / 2, 120 + i * 80));
  const top = 120 + titleLines.length * 80;
  const size = 820;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect((CARD_W - size) / 2 - 12, top - 12, size + 24, size + 24);
  ctx.drawImage(img, (CARD_W - size) / 2, top, size, size);
  ctx.font = '700 44px Rubik, Arial, sans-serif';
  ctx.fillText(`🦸 ${hero.name}`, CARD_W / 2, top + size + 90);
  return toPng(canvas);
}
