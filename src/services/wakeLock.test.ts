import { afterEach, describe, expect, it, vi } from 'vitest';
import { keepScreenOn } from './wakeLock';

/** jsdom has no wake lock: give it a fake one (removed after each test). */
function fakeWakeLock(request: () => Promise<{ release: () => Promise<void> }>) {
  Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true });
}

afterEach(() => {
  Reflect.deleteProperty(navigator, 'wakeLock');
});

describe('keepScreenOn', () => {
  it('does nothing where the browser has no wake lock', () => {
    expect(() => keepScreenOn()()).not.toThrow();
  });

  it('takes the screen lock and lets it go on release', async () => {
    const release = vi.fn(() => Promise.resolve());
    const request = vi.fn(() => Promise.resolve({ release }));
    fakeWakeLock(request);
    const stop = keepScreenOn();
    await Promise.resolve();
    await Promise.resolve();
    expect(request).toHaveBeenCalledWith('screen');
    stop();
    expect(release).toHaveBeenCalled();
  });

  it('a lock that arrives after release is let go at once', async () => {
    const release = vi.fn(() => Promise.resolve());
    fakeWakeLock(() => Promise.resolve({ release }));
    keepScreenOn()();
    await Promise.resolve();
    await Promise.resolve();
    expect(release).toHaveBeenCalled();
  });
});
