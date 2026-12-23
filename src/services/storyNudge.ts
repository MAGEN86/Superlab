import { appConfig, currentCredits, isAdmin, priceOf } from './appConfig';
import { isMockMode } from './aiService';
import { loadHeroes, loadSettings, loadStories, saveSettings } from './storage';

/**
 * Nudges new users toward their first illustrated book (they start with only a few credits):
 *  - the hero card's one-time "📖 let's try a story" invite from פרופסור ינשופי,
 *  - a one-line warning tip before a hero that would leave too little for a book,
 *  - the story form starts at 3 pages when 5 can't be paid for.
 * Never for the owner, in demo mode or where credits are not used.
 */

/** The smallest book (pages) – what the nudges point to. */
export const FIRST_BOOK_PAGES = 3;

export interface NudgeState {
  heroes: number;
  stories: number;
  /** null = credits are not used here. */
  credits: number | null;
  /** The invite was already shown once. */
  seen: boolean;
  /** Owner or demo mode → never nudge. */
  skip: boolean;
  storyOn: boolean;
  /** Credits for the smallest book. */
  bookPrice: number;
}

/** Hero card invite: from the first hero on (most new users made one hero and never saw a book, Dec 2026), no book yet, enough credits for a 3-page book, never shown before. */
export function inviteDue(s: NudgeState): boolean {
  return !s.skip && s.storyOn && !s.seen && s.credits !== null && s.bookPrice > 0
    && s.heroes >= 1 && s.stories === 0 && s.credits >= s.bookPrice;
}

/** Before another hero: exactly enough for the smallest book now, no book yet (one more hero would leave too little). */
export function warnDue(s: NudgeState): boolean {
  return !s.skip && s.storyOn && s.credits !== null && s.bookPrice > 0 && s.heroes >= 1 && s.stories === 0
    && s.credits >= s.bookPrice && s.credits - priceOfOne(s) < s.bookPrice;
}

const priceOfOne = (s: NudgeState) => s.bookPrice / FIRST_BOOK_PAGES;

function currentState(credits = currentCredits()): NudgeState {
  return {
    heroes: loadHeroes().length,
    stories: loadStories().length,
    credits,
    seen: loadSettings().storyInviteSeen === true,
    skip: isAdmin() || isMockMode(),
    storyOn: appConfig().features.story,
    bookPrice: priceOf(FIRST_BOOK_PAGES),
  };
}

export const storyInviteDue = (credits?: number | null): boolean => inviteDue(currentState(credits));
export const thirdHeroWarningDue = (credits?: number | null): boolean => warnDue(currentState(credits));

/** The invite is shown once ever, even if the child ignores it. */
export function markStoryInviteSeen(): void {
  saveSettings({ storyInviteSeen: true });
}

/** The story form's first page count: 5, or 3 when 5 pages can't be paid for (but 3 can). */
export function defaultPageCount(credits = currentCredits()): 3 | 5 {
  if (credits === null) return 5;
  return credits < priceOf(5) && credits >= priceOf(FIRST_BOOK_PAGES) ? 3 : 5;
}
