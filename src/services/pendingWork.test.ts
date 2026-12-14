import { beforeEach, describe, expect, it } from 'vitest';
import { kikiDraft } from '../test/fixtures';
import type { PendingBook, PendingHero } from '../types/pending';
import { clearPendingBook, isRunning, markRunning, markStopped, pendingBook, pendingHero, PENDING_HERO_MAX_AGE_MS, resetPendingForTests, savePendingBook, savePendingHero, takeAutoResume } from './pendingWork';

const book = (jobId = 'job-1'): PendingBook => ({
  jobId,
  heroId: 'hero-1',
  lang: 'he',
  settings: { arena: 'future-city', tone: 'funny', pageCount: 3 },
  plan: { title: 'ספר', pages: [], villainEmoji: '🤖', powerEmoji: '⚡' },
  usedMock: false,
  seed: 1,
  pages: [],
  startedAt: new Date().toISOString(),
});

beforeEach(() => resetPendingForTests());

describe('pendingWork', () => {
  it('keeps one book until it is saved (only its own job clears it)', () => {
    savePendingBook(book());
    expect(pendingBook()?.jobId).toBe('job-1');
    clearPendingBook('job-other');
    expect(pendingBook()?.jobId).toBe('job-1');
    clearPendingBook('job-1');
    expect(pendingBook()).toBeNull();
  });

  it('goes on by itself only once per session, and never while it runs', () => {
    markRunning('job-1');
    expect(isRunning('job-1')).toBe(true);
    expect(takeAutoResume('job-1')).toBe(false);
    markStopped('job-1');
    expect(takeAutoResume('job-1')).toBe(true);
    expect(takeAutoResume('job-1')).toBe(false);
  });

  it('a hero left too long is forgotten', () => {
    const hero: PendingHero = { jobId: 'h-1', draft: kikiDraft(), heroId: 'x', variant: 0, redraw: false, startedAt: new Date(1_000).toISOString() };
    savePendingHero(hero);
    expect(pendingHero(1_000 + 60_000)?.jobId).toBe('h-1');
    expect(pendingHero(1_000 + PENDING_HERO_MAX_AGE_MS + 1)).toBeNull();
    expect(pendingHero(1_000)).toBeNull(); // dropped for good
  });
});
