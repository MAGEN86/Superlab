import type { Hero, Story } from '../types/hero';
import { accountsEnabled, currentAccessToken, LAB_API } from './auth';

/**
 * Tells the lab server about a new hero picture, so the owner gets it on Telegram (with the picture).
 * Fire-and-forget: never slows the child down and never shows an error. Only on the published site (accounts on).
 */
export function notifyHeroCreated(hero: Hero, redraw: boolean): void {
  const token = currentAccessToken();
  if (!accountsEnabled() || !token) return;
  const [a, b] = hero.animals;
  const body = JSON.stringify({
    name: hero.name,
    animals: `${a.emoji} ${a.nameHe} + ${b.emoji} ${b.nameHe}`,
    // Only real pictures (the compressed JPEG); a demo SVG goes as text only.
    image: /^data:image\/(jpeg|png|webp);base64,/.test(hero.imageUrl) ? hero.imageUrl : undefined,
    redraw,
  });
  void fetch(`${LAB_API}?action=hero-created`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body,
    keepalive: body.length < 60_000, // small notices survive a closing tab
  }).catch(() => {});
}

/**
 * Tells the lab server about a new book (title, heroes, pages + its first real picture) → Telegram to the owner.
 * Demo books (no real picture) are not reported. Fire-and-forget, like notifyHeroCreated.
 */
export function notifyStoryCreated(story: Story, heroName: string): void {
  const token = currentAccessToken();
  if (!accountsEnabled() || !token) return;
  // Only books with at least one real AI picture (a demo book has none; a page that fell back to demo is fine).
  const image = story.pages.map((p) => p.imageUrl).find((url) => /^data:image\/(jpeg|png|webp);base64,/.test(url));
  if (!image) return;
  const body = JSON.stringify({ title: story.title, hero: heroName, friend: story.friend?.name, pages: story.pages.length, image });
  void fetch(`${LAB_API}?action=story-created`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body,
    keepalive: body.length < 60_000,
  }).catch(() => {});
}

export type ReportReason = 'scary' | 'inappropriate' | 'wrong' | 'other';

export interface ContentReport {
  what: 'hero' | 'story' | 'coloring';
  name: string;
  /** The reported picture (only real JPEG/PNG/WebP pictures are attached). */
  image?: string;
  page?: number;
}

/** 🚩 Sends a report about AI content to the owner (with the picture). true = it reached the server. */
export async function reportContent(report: ContentReport, reason: ReportReason): Promise<boolean> {
  const token = currentAccessToken();
  const image = report.image && /^data:image\/(jpeg|png|webp);base64,/.test(report.image) ? report.image : undefined;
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
