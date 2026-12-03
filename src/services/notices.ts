import type { Hero } from '../types/hero';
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
