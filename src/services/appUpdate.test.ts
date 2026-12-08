import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isStaleFileError, loadScreen, reloadOnce } from './appUpdate';

beforeEach(() => sessionStorage.clear());

describe('a screen file from the previous version', () => {
  it('recognises the browsers’ "file is gone" errors', () => {
    expect(isStaleFileError(new TypeError('Failed to fetch dynamically imported module: https://x/assets/A-1.js'))).toBe(true);
    expect(isStaleFileError(new TypeError('Importing a module script failed.'))).toBe(true);
    expect(isStaleFileError(new Error('error loading dynamically imported module'))).toBe(true);
    expect(isStaleFileError(new Error('Unable to preload CSS for /assets/A.css'))).toBe(true);
    expect(isStaleFileError(new Error('Cannot read properties of undefined'))).toBe(false);
  });

  it('reloads once – never again within a minute (no loop)', () => {
    const reload = vi.fn();
    expect(reloadOnce(reload, 1_000_000)).toBe(true);
    expect(reloadOnce(reload, 1_030_000)).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(reloadOnce(reload, 1_070_000)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('a lazy screen whose file is gone reloads the app instead of failing', async () => {
    const reload = vi.fn();
    const load = loadScreen(() => Promise.reject(new TypeError('Failed to fetch dynamically imported module: /a.js')), reload);
    const result = await Promise.race([load().then(() => 'loaded', () => 'failed'), new Promise((r) => setTimeout(() => r('waiting'), 20))]);
    expect(result).toBe('waiting'); // stays pending while the page reloads
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('other errors – or a second failure right after the reload – still reach the error screen', async () => {
    const reload = vi.fn();
    await expect(loadScreen(() => Promise.reject(new Error('boom')), reload)()).rejects.toThrow('boom');
    reloadOnce(reload);
    const stale = loadScreen(() => Promise.reject(new TypeError('Failed to fetch dynamically imported module: /a.js')), reload);
    await expect(stale()).rejects.toThrow('dynamically imported module');
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('a screen that loads is untouched', async () => {
    await expect(loadScreen(() => Promise.resolve({ default: 1 }))()).resolves.toEqual({ default: 1 });
  });
});
