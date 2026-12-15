import { useEffect, useRef } from 'react';
import { openBackLayer } from '../services/backLayers';

/**
 * While `open` is true, the phone's back button calls `close` (and stays on this screen) instead of leaving it.
 * Closing it any other way (`open` turns false) takes its history entry away; leaving the screen with it open is fine.
 */
export function useBackLayer(open: boolean, close: () => void): void {
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    if (!open) return;
    let byBack = false;
    const handle = openBackLayer(() => {
      byBack = true;
      closeRef.current();
    });
    return () => {
      if (byBack) return;
      // After the commit: still on screen = closed by the component; gone = the screen was left with it open.
      queueMicrotask(() => (mounted.current ? handle.closeFromUi() : handle.dispose()));
    };
  }, [open]);
}
