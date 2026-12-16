import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { REPAINT_EVERY_MS, repaintScreen, watchScreenRepaint } from './repaint';

const layers = () => document.body.querySelectorAll('div[aria-hidden="true"]').length;

describe('🩹 full-screen redraw (the white band in the Play app)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => setTimeout(() => cb(0), 16));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  it('puts an invisible full-screen layer for two frames, then takes it away', () => {
    repaintScreen();
    repaintScreen(); // one at a time
    expect(layers()).toBe(1);
    const layer = document.body.querySelector('div[aria-hidden="true"]') as HTMLElement;
    expect(layer.style.pointerEvents).toBe('none');
    vi.advanceTimersByTime(40);
    expect(layers()).toBe(0);
  });

  it('the Play app redraws when the screen changes and every few seconds; a browser never', () => {
    const stopBrowser = watchScreenRepaint(false);
    window.dispatchEvent(new Event('resize'));
    vi.advanceTimersByTime(REPAINT_EVERY_MS);
    expect(layers()).toBe(0);
    stopBrowser();

    const stop = watchScreenRepaint(true);
    window.dispatchEvent(new Event('focus'));
    expect(layers()).toBe(1);
    vi.advanceTimersByTime(40);
    expect(layers()).toBe(0);
    vi.advanceTimersByTime(REPAINT_EVERY_MS - 40); // the regular redraw, now
    expect(layers()).toBe(1);
    stop();
  });
});
