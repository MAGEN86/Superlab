import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { generateHero } from '../../services/aiService';
import { generateStory } from '../../services/storyService';
import { kikiDraft } from '../../test/fixtures';
import type { Hero, Story } from '../../types/hero';
import { BEDTIME_AFTER_READ_MS, BEDTIME_BEFORE_READ_MS, bedtimeQuietMs } from './bedtime';

// Instant page turns (no animation frames to wait for).
vi.mock('framer-motion', async (original) => ({
  ...(await original<typeof import('framer-motion')>()),
  useReducedMotion: () => true,
}));

/** A fake voice: the test says when a reading ends. */
const voice = {
  supported: true,
  speak: vi.fn(),
  stop: vi.fn(),
  onEnd: undefined as undefined | (() => void),
};
vi.mock('../../hooks/useSpeech', async (original) => ({
  ...(await original<typeof import('../../hooks/useSpeech')>()),
  useSpeech: (options: { onEnd?: () => void }) => {
    voice.onEnd = options.onEnd;
    return { supported: voice.supported, mode: 'ai', speaking: false, loading: false, failed: false, hasHebrewVoice: true, speak: voice.speak, stop: voice.stop };
  },
}));
vi.mock('../../services/speechService', async (original) => ({
  ...(await original<typeof import('../../services/speechService')>()),
  prefetchAllSpeech: () => Promise.resolve(),
  prefetchSpeech: () => {},
}));

const { StoryBook } = await import('./StoryBook');

let hero: Hero;
let story: Story;

beforeEach(async () => {
  vi.useRealTimers();
  hero = await generateHero(kikiDraft(), { mockDelayMs: 0, provider: null });
  story = await generateStory(hero, { arena: 'space', tone: 'funny', pageCount: 3 }, { mockDelayMs: 0, provider: null });
  voice.supported = true;
  voice.speak.mockClear();
  voice.stop.mockClear();
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

const pageLabel = () => document.querySelector('[aria-live="polite"]')?.textContent;
const finishReading = () => act(() => voice.onEnd?.());
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

describe('StoryBook – 🌙 bedtime', () => {
  it('reads every page aloud, turns the pages by itself and says good night after the end', () => {
    render(<StoryBook story={story} hero={hero} onBack={() => {}} />);
    expect(screen.queryByTestId('bedtime-sky')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /סיפור לפני השינה/ }));
    // the cover is read inside the tap; the room goes dark; "read to me" makes way
    expect(voice.speak).toHaveBeenLastCalledWith(story.title);
    expect(screen.getByTestId('bedtime-sky')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /הקרא לי/ })).not.toBeInTheDocument();

    for (const page of story.pages) {
      finishReading();
      wait(BEDTIME_AFTER_READ_MS - 1);
      expect(pageLabel()).not.toBe(`עמוד ${page.pageNumber} מתוך 3`); // a breath before the page turns
      wait(1);
      expect(pageLabel()).toBe(`עמוד ${page.pageNumber} מתוך 3`);
      wait(BEDTIME_BEFORE_READ_MS);
      expect(voice.speak).toHaveBeenLastCalledWith(page.text);
    }
    finishReading();
    wait(BEDTIME_AFTER_READ_MS);
    expect(pageLabel()).toBe('הסוף');
    wait(BEDTIME_BEFORE_READ_MS);
    const calls = voice.speak.mock.calls.length;
    finishReading();
    wait(BEDTIME_AFTER_READ_MS);
    expect(voice.speak).toHaveBeenCalledTimes(calls); // nothing more to read
    fireEvent.click(screen.getByRole('button', { name: /לילה טוב/ }));
    // a tap turns the lights back on
    expect(screen.queryByTestId('bedtime-sky')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /סיפור לפני השינה/ })).toBeInTheDocument();
  });

  it('"lights on" stops the reading and the pages stay put', () => {
    render(<StoryBook story={story} hero={hero} onBack={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /סיפור לפני השינה/ }));
    fireEvent.click(screen.getByRole('button', { name: /להדליק את האור/ }));
    expect(voice.stop).toHaveBeenCalled();
    finishReading(); // a late end of the stopped reading
    wait(BEDTIME_AFTER_READ_MS + BEDTIME_BEFORE_READ_MS);
    expect(pageLabel()).toBe('כריכה');
    expect(screen.queryByTestId('bedtime-sky')).not.toBeInTheDocument();
  });

  it('without a voice the pages still turn, after a quiet pause by the page length', () => {
    voice.supported = false;
    render(<StoryBook story={story} hero={hero} onBack={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /סיפור לפני השינה/ }));
    expect(voice.speak).not.toHaveBeenCalled();
    wait(bedtimeQuietMs(story.title));
    wait(BEDTIME_AFTER_READ_MS);
    expect(pageLabel()).toBe('עמוד 1 מתוך 3');
  });
});

describe('bedtimeQuietMs', () => {
  it('gives short pages 5 s and never more than 18 s', () => {
    expect(bedtimeQuietMs('קצר')).toBe(5000);
    expect(bedtimeQuietMs('א'.repeat(1000))).toBe(18000);
  });
});
