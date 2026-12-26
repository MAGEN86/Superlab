import { loadScreen } from './appUpdate';
import { t } from '../i18n';
import type { Hero, Story } from '../types/hero';
import { asJpeg } from './imageUtils';

/**
 * Download helpers: hero image → PNG/JPEG file, whole story → a printable PDF book (storyPdf.ts).
 * Mock SVG art is rasterized to PNG so it opens everywhere (Photos, Word, printing).
 */

/** Removes characters Windows / macOS don't allow in file names. Hebrew is kept. */
export function safeFileName(name: string, fallback = 'גיבור'): string {
  const clean = [...name]
    .filter((ch) => ch.charCodeAt(0) >= 0x20 && !'\\/:*?"<>|'.includes(ch))
    .join('')
    .replace(/\p{Extended_Pictographic}|\p{Variation_Selector}/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return clean || fallback;
}

export function extensionFor(mime: string): string {
  if (/png/.test(mime)) return 'png';
  if (/jpe?g/.test(mime)) return 'jpg';
  if (/webp/.test(mime)) return 'webp';
  return 'png';
}

/** SVG data URL → PNG blob via canvas (browser only). */
async function rasterizeSvg(dataUrl: string, longSide = 1600): Promise<Blob> {
  const img = new Image();
  img.src = dataUrl;
  await img.decode();
  const ratio = (img.naturalWidth || 512) / (img.naturalHeight || 512);
  const canvas = document.createElement('canvas');
  canvas.width = ratio >= 1 ? longSide : Math.round(longSide * ratio);
  canvas.height = ratio >= 1 ? Math.round(longSide / ratio) : longSide;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas not available');
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('toBlob failed'))), 'image/png'),
  );
}

/** Any image URL used in the app → a downloadable Blob. */
export async function imageToBlob(url: string): Promise<Blob> {
  if (url.startsWith('data:image/svg')) return rasterizeSvg(url);
  const res = await fetch(url);
  return res.blob();
}

/** A picture as a file to download or share: JPEG / PNG, never WebP (WhatsApp takes it for a sticker). */
export const pictureFile = async (url: string): Promise<Blob> => imageToBlob(await asJpeg(url));

export function downloadBlob(blob: Blob, fileName: string): void {
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
}

export async function downloadImage(url: string, baseName: string): Promise<void> {
  const blob = await pictureFile(url);
  downloadBlob(blob, `${safeFileName(baseName)}.${extensionFor(blob.type)}`);
}

export async function downloadHeroImage(hero: Hero): Promise<void> {
  await downloadImage(hero.imageUrl, hero.name);
}

/* ---------------- Story → printable PDF picture book ---------------- */

/** iPhone / iPad: a downloaded blob only opens a preview, so the share sheet ("Save to Files", print) is better. */
function isIos(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

/** Saves a finished file: a normal download (computers, Android / the Play app), the share sheet on iOS. */
export async function saveFile(blob: Blob, fileName: string, title = fileName): Promise<void> {
  if (isIos()) {
    const file = new File([blob], fileName, { type: blob.type });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        // fall through to the download
      }
    }
  }
  downloadBlob(blob, fileName);
}

/**
 * The whole story as an A4 PDF book (cover, one page per story page, "הסוף") – ready to print.
 * The builder is a lazy chunk, so the main bundle stays small. `friend` = the friend's saved hero (cover picture).
 */
export async function downloadStoryPdf(story: Story, hero: Hero, friend?: Hero | null): Promise<void> {
  const { buildStoryPdf } = await loadScreen(() => import('./storyPdf'))();
  const pdf = await buildStoryPdf({ story, hero, friend });
  await saveFile(pdf, `${safeFileName(story.title, t('share.storyFile'))}.pdf`, story.title);
}

/** Saves everything the child made to one file (restore it in the parents' panel). */
export function downloadBackup(backup: object, date = new Date()): void {
  const stamp = date.toISOString().slice(0, 10);
  downloadBlob(new Blob([JSON.stringify(backup)], { type: 'application/json' }), `גיבוי מעבדת גיבורי-העל ${stamp}.json`);
}
