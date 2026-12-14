import { afterEach, describe, expect, it, vi } from 'vitest';
import { handleGuardPop, holdScreen, isScreenHeld, resetScreenHoldForTests, subscribeBlockedBack } from './screenHold';

afterEach(() => {
  resetScreenHoldForTests();
  vi.restoreAllMocks();
});

describe('screenHold – back can not leave a hero / book being made', () => {
  it('back while held: the screen stays, the guard goes back, the loader is told', () => {
    const push = vi.spyOn(window.history, 'pushState');
    const told = vi.fn();
    subscribeBlockedBack(told);
    const release = holdScreen();
    expect(isScreenHeld()).toBe(true);
    expect(push).toHaveBeenCalledTimes(1);
    expect(handleGuardPop()).toBe(true); // handled: App does not change the screen
    expect(push).toHaveBeenCalledTimes(2);
    expect(told).toHaveBeenCalledTimes(1);
    release();
    release(); // twice is harmless
    expect(isScreenHeld()).toBe(false);
  });

  it('release removes its own guard, and that pop is ignored', () => {
    vi.spyOn(window.history, 'state', 'get').mockReturnValue({ labHold: true });
    vi.spyOn(window.history, 'pushState').mockImplementation(() => {});
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    const release = holdScreen();
    release();
    expect(back).toHaveBeenCalledTimes(1);
    expect(handleGuardPop()).toBe(true); // our own back
  });

  it('not held: an ordinary back (an old guard is skipped right after)', () => {
    vi.spyOn(window.history, 'state', 'get').mockReturnValue({ labHold: true });
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    expect(handleGuardPop()).toBe(false); // the screen goes back as usual
    expect(back).toHaveBeenCalledTimes(1);
    expect(handleGuardPop()).toBe(true); // …and the step over the guard changes nothing
  });
});
