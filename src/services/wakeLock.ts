/**
 * Keeps the screen on (Screen Wake Lock API) – the bedtime book reads itself page by page,
 * nobody touches the phone, and it must not go dark half way. Silently does nothing where unsupported.
 * Returns a release function. The browser drops the lock when the page is hidden; it is taken again on return.
 */
export function keepScreenOn(): () => void {
  const wakeLock = typeof navigator !== 'undefined' && 'wakeLock' in navigator ? navigator.wakeLock : undefined;
  if (!wakeLock) return () => {};
  let lock: Pick<WakeLockSentinel, 'release'> | null = null;
  let released = false;
  const take = () => {
    wakeLock
      .request('screen')
      .then((l) => {
        if (released) void l.release().catch(() => {});
        else lock = l;
      })
      .catch(() => {});
  };
  const onVisible = () => {
    if (document.visibilityState === 'visible' && !released) take();
  };
  take();
  document.addEventListener('visibilitychange', onVisible);
  return () => {
    released = true;
    document.removeEventListener('visibilitychange', onVisible);
    void lock?.release().catch(() => {});
    lock = null;
  };
}
