import type { PendingBook, PendingHero } from '../types/pending';
import { releaseKeptPictures } from './notices';
import { loadPendingWork, savePendingWork } from './storage';

/**
 * Work that was paid for must not be lost when the app is closed half way (a child taps home / back, the phone
 * freezes the app). Two layers:
 * 1. This device remembers the book / hero being made (storage `pending`): a book keeps its words and every page
 *    drawn so far; the lab goes on with it when it opens again (and no other book is started meanwhile).
 * 2. Every picture has a key (ImageRequest.key): the server draws and charges a key once and keeps the picture, so
 *    the page / hero that was being drawn when the app closed comes back for free.
 */

/** A hero not finished within this time is forgotten (the server keeps its picture for a day). */
export const PENDING_HERO_MAX_AGE_MS = 20 * 60 * 60_000;

/** Jobs running in this app session right now (a pending job that is not running was cut off). */
const running = new Set<string>();
/** Books / heroes the lab already went on with by itself this session – after that only the child's button does. */
const autoResumed = new Set<string>();

export const markRunning = (jobId: string): void => void running.add(jobId);
export const markStopped = (jobId: string): void => void running.delete(jobId);
export const isRunning = (jobId: string): boolean => running.has(jobId);

/** True the first time only: the lab may go on with this job by itself once per session. */
export function takeAutoResume(jobId: string): boolean {
  if (autoResumed.has(jobId) || running.has(jobId)) return false;
  autoResumed.add(jobId);
  return true;
}

const validBook = (book: unknown): book is PendingBook => {
  const b = book as PendingBook | undefined;
  return Boolean(b && typeof b.jobId === 'string' && typeof b.heroId === 'string' && Array.isArray(b.pages) && Array.isArray(b.plan?.pages));
};

/** The book still being made on this device (at most one), or null. */
export function pendingBook(): PendingBook | null {
  const { book } = loadPendingWork();
  return validBook(book) ? book : null;
}

export function savePendingBook(book: PendingBook): void {
  savePendingWork({ book });
}

/** The book is saved (or dropped): forget it here and on the server. */
export function clearPendingBook(jobId: string): void {
  if (pendingBook()?.jobId === jobId) savePendingWork({ book: undefined });
  releaseKeptPictures(jobId);
}

export function pendingHero(now = Date.now()): PendingHero | null {
  const { hero } = loadPendingWork();
  if (!hero || typeof hero.jobId !== 'string' || !hero.draft || !Array.isArray(hero.draft.animals)) return null;
  if (now - Date.parse(hero.startedAt) > PENDING_HERO_MAX_AGE_MS) {
    savePendingWork({ hero: undefined });
    return null;
  }
  return hero;
}

export function savePendingHero(hero: PendingHero): void {
  savePendingWork({ hero });
}

export function clearPendingHero(jobId: string): void {
  if (loadPendingWork().hero?.jobId === jobId) savePendingWork({ hero: undefined });
  releaseKeptPictures(jobId);
}

/** Tests only. */
export function resetPendingForTests(): void {
  running.clear();
  autoResumed.clear();
}
