import type { Hero, Story } from '../types/hero';
import { accountsEnabled, currentAccessToken, LAB_API } from './auth';
import { imageToBlob } from './download';
import { asJpeg, compressImage } from './imageUtils';

/**
 * Tells the lab server about a new hero picture, so the owner gets it on Telegram (with the picture).
 * Fire-and-forget: never slows the child down and never shows an error. Only on the published site (accounts on).
 */
export function notifyHeroCreated(hero: Hero, redraw: boolean): void {
  const token = currentAccessToken();
  if (!accountsEnabled() || !token) return;
  const [a, b] = hero.animals;
  // Only real pictures; a demo SVG goes as text only.
  const image = RASTER.test(hero.imageUrl) ? hero.imageUrl : undefined;
  void sendNotice('hero-created', token, { name: hero.name, animals: `${a.emoji} ${a.nameHe} + ${b.emoji} ${b.nameHe}`, redraw }, image);
}

/** Sends a notice with its picture as JPEG (Telegram). Never throws. */
async function sendNotice(action: string, token: string, about: object, image: string | undefined): Promise<void> {
  try {
    const body = JSON.stringify({ ...about, image: image && (await asJpeg(image)) });
    await fetch(`${LAB_API}?action=${action}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body,
      keepalive: body.length < 60_000, // small notices survive a closing tab
    });
  } catch {
    // only a notice
  }
}

/**
 * Tells the lab server about a new book (title, heroes, pages + its first real picture) → Telegram to the owner.
 * Demo books (no real picture) are not reported. Fire-and-forget, like notifyHeroCreated.
 */
export function notifyStoryCreated(story: Story, heroName: string): void {
  const token = currentAccessToken();
  if (!accountsEnabled() || !token) return;
  // Only books with at least one real AI picture (a demo book has none; a page that fell back to demo is fine).
  const image = story.pages.map((p) => p.imageUrl).find((url) => RASTER.test(url));
  if (!image) return;
  void sendNotice('story-created', token, { title: story.title, hero: heroName, friend: story.friend?.name, pages: story.pages.length }, image);
}

/**
 * The book / hero was saved: the server may forget its kept pictures (services/pendingWork.ts). Fire-and-forget –
 * left-overs are deleted by the server within a day anyway.
 */
export function releaseKeptPictures(job: string): void {
  const token = currentAccessToken();
  if (!accountsEnabled() || !token) return;
  void fetch(`${LAB_API}?action=kept-done`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ job }),
    keepalive: true,
  }).catch(() => {});
}

export type ReportReason = 'scary' | 'inappropriate' | 'wrong' | 'other';

export interface ContentReport {
  /** hall = a hero in the 🏛️ Hall of Heroes (the server attaches its picture from the hall itself). */
  what: 'hero' | 'story' | 'coloring' | 'hall';
  name: string;
  /** The hall entry's id (what = 'hall'). */
  entry?: string;
  /** The reported picture (only real JPEG/PNG/WebP pictures are attached). */
  image?: string;
  page?: number;
}

const RASTER = /^data:image\/(jpeg|png|webp);base64,/;
/** The server takes pictures up to ~2 MB of base64 – bigger ones are shrunk first. */
const MAX_REPORT_PICTURE = 1_900_000;

const blobToDataUrl = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('read failed'));
    reader.readAsDataURL(blob);
  });

/**
 * The reported picture as a JPEG / PNG the owner's Telegram can show: a drawing in SVG (an old demo hero) is turned
 * into a PNG, a very big picture is shrunk. undefined = no picture could be made (the report still goes, as text).
 */
export async function reportPicture(url: string | undefined): Promise<string | undefined> {
  if (!url) return undefined;
  try {
    let picture = url.startsWith('data:image/svg') ? await blobToDataUrl(await imageToBlob(url)) : await asJpeg(url);
    if (picture.length > MAX_REPORT_PICTURE) picture = await compressImage(picture, 1280, 0.9);
    return RASTER.test(picture) && picture.length <= MAX_REPORT_PICTURE ? picture : undefined;
  } catch {
    return undefined;
  }
}

/** 🚩 Sends a report about AI content to the owner (with the picture). true = it reached the server. */
export async function reportContent(report: ContentReport, reason: ReportReason): Promise<boolean> {
  const token = currentAccessToken();
  const image = await reportPicture(report.image);
  try {
    const res = await fetch(`${LAB_API}?action=report`, {
      method: 'POST',
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...report, image, reason }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
