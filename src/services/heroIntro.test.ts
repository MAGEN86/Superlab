import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Hero } from '../types/hero';
import { MOVIE_SECONDS, drawMovieFrame, movieState, playHeroIntro, progress } from './heroIntro';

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

/** A 2D context that accepts every call – and, like old Safari / Chrome, has NO roundRect. */
function fakeContext(): CanvasRenderingContext2D {
  const gradient = { addColorStop: () => {} };
  return new Proxy({} as Record<string | symbol, unknown>, {
    get: (target, key) => {
      if (key in target) return target[key];
      if (key === 'roundRect') return undefined;
      if (key === 'measureText') return () => ({ width: 100 });
      if (key === 'createRadialGradient' || key === 'createLinearGradient') return () => gradient;
      return () => {};
    },
    set: (target, key, value) => {
      target[key] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

const hero = {
  name: 'אריה-נשר',
  imageUrl: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>',
  animals: [
    { id: 'lion', label: 'אריה', labelEn: 'lion', emoji: '🦁' },
    { id: 'eagle', label: 'נשר', labelEn: 'eagle', emoji: '🦅' },
  ],
} as unknown as Hero;

describe('hero intro on real devices', () => {
  const setDecode = (decode: () => Promise<void>) =>
    Object.defineProperty(HTMLImageElement.prototype, 'decode', { value: decode, configurable: true, writable: true });
  afterEach(() => {
    vi.unstubAllGlobals();
    delete (HTMLImageElement.prototype as { decode?: unknown }).decode; // jsdom has none
  });

  it('draws on browsers without roundRect (old Safari / Chrome)', () => {
    const picture = { naturalWidth: 10, naturalHeight: 10 } as HTMLImageElement;
    const assets = { hero, picture, emojis: ['🦁', '🦅'] as [string, string], name: 'x', animalsLine: 'y', labName: 'z', rtl: true };
    for (const time of [0, 1.1, 1.5, 3, MOVIE_SECONDS]) expect(() => drawMovieFrame(fakeContext(), time, assets)).not.toThrow();
  });

  it('"skip" works while the picture is still loading', async () => {
    setDecode(() => new Promise(() => {})); // the picture never finishes loading
    const skip = new AbortController();
    const playing = playHeroIntro(hero, document.createElement('canvas'), { sound: false, signal: skip.signal });
    skip.abort();
    await expect(playing).resolves.toBeUndefined();
  });

  it('never waits for sound: a phone that holds resume() until the next tap still plays and can be skipped', async () => {
    setDecode(() => Promise.resolve());
    const canvas = document.createElement('canvas');
    const ctx = fakeContext();
    vi.spyOn(canvas, 'getContext').mockReturnValue(ctx as never);
    const resume = vi.fn(() => new Promise<void>(() => {})); // iPhone without a fresh tap: pending forever
    vi.stubGlobal(
      'AudioContext',
      class {
        state = 'suspended';
        resume = resume;
        close = () => Promise.resolve();
      },
    );
    const drawn = vi.fn();
    ctx.fillRect = drawn;
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => setTimeout(() => cb(performance.now()), 0));
    const skip = new AbortController();
    const playing = playHeroIntro(hero, canvas, { sound: true, signal: skip.signal });
    await vi.waitFor(() => expect(drawn).toHaveBeenCalled()); // the movie is on screen
    expect(resume).toHaveBeenCalled();
    skip.abort();
    await expect(playing).resolves.toBeUndefined();
  });
});
