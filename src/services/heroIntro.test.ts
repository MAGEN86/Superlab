import { describe, expect, it } from 'vitest';
import { MOVIE_SECONDS, movieState, progress } from './heroIntro';

describe('hero intro timeline', () => {
  it('progress runs 0→1 inside its window only', () => {
    expect(progress(0, 1, 2)).toBe(0);
    expect(progress(1.5, 1, 2)).toBe(0.5);
    expect(progress(5, 1, 2)).toBe(1);
  });

  it('lasts 5 seconds', () => expect(MOVIE_SECONDS).toBe(5));

  it('animals first, then a flash, then the hero, then the name', () => {
    const start = movieState(0);
    expect(start.animals).toBe(0);
    expect(start.heroScale).toBe(0);
    expect(start.banner).toBe(0);

    expect(movieState(1.0).animals).toBeCloseTo(1);
    expect(movieState(1.05).flash).toBeGreaterThan(0.8);
    expect(movieState(1.5).animals).toBe(-1);
    expect(movieState(1.5).heroScale).toBeGreaterThan(0);

    const end = movieState(MOVIE_SECONDS);
    expect(end.flash).toBe(0);
    expect(end.banner).toBeCloseTo(1);
    expect(end.labTag).toBeCloseTo(1);
    expect(end.heroScale).toBeCloseTo(1.08);
  });
});
