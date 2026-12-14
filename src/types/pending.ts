import type { Lang } from '../i18n';
import type { StoryPlan } from '../services/mock/storyTexts';
import type { HeroDraft, StoryPage, StorySettings } from './hero';

/**
 * A book that was started and is not finished yet (services/pendingWork.ts). Saved on this device after the words are
 * written and again after every page, so a book whose app was closed half way goes on from the next page: the pages
 * already drawn (and paid for) are kept, and the page that was being drawn comes back from the server for free
 * (its picture key is `<jobId>-<page index>`).
 */
export interface PendingBook {
  jobId: string;
  heroId: string;
  friendId?: string;
  lang: Lang;
  /** The settings as the book uses them (already softened). */
  settings: StorySettings;
  plan: StoryPlan;
  /** The words came from the demo texts (no AI). */
  usedMock: boolean;
  seed: number;
  /** The pages drawn so far, in order. */
  pages: StoryPage[];
  startedAt: string;
}

/** A hero being drawn: if the app is closed meanwhile, the lab finishes it when it opens again (its picture key = jobId). */
export interface PendingHero {
  jobId: string;
  draft: HeroDraft;
  /** The hero's id (a new id for a new hero, the old one when replacing). */
  heroId: string;
  variant: number;
  /** Drawn again over an existing hero ("redraw" / "edit" → replace). */
  redraw: boolean;
  startedAt: string;
}

export interface PendingWork {
  book?: PendingBook;
  hero?: PendingHero;
}
