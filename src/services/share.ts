import type { Hero, Story } from '../types/hero';
import { coloringPage } from './activityPages';
import { downloadBlob, extensionFor, imageToBlob, safeFileName } from './download';

/**
 * Sharing to WhatsApp & friends.
 * Phones: the system share sheet with the file (picture, or the book as ONE PDF) + a short Hebrew message.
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
  const names = story.friend ? `${hero.name} ו${story.friend.name}` : hero.name;
  return `📖 "${story.title}" – ספר שכתבנו עם ${names} במעבדת גיבורי-העל (${story.pages.length} עמודים).${link ? `\n🧪 ${link}` : ''}`;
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

/**
 * The book as ONE file: the same printable A4 PDF as "הורדת הספר (PDF)" – easy to send on WhatsApp in one go
 * (not a pile of pictures). The PDF builder is a lazy chunk. `friend` = the friend's saved hero (cover picture).
 */
export async function storySharePack(story: Story, hero: Hero, friend?: Hero | null): Promise<SharePack> {
  const { buildStoryPdf } = await import('./storyPdf');
  const pdf = await buildStoryPdf({ story, hero, friend });
  return { files: [{ blob: pdf, name: `${safeFileName(story.title, 'סיפור')}.pdf` }], title: story.title, text: storyShareText(story, hero) };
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

/* ---------- canvas helpers (used by the PDF book) ---------- */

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
