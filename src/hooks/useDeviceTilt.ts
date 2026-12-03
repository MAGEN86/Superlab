import { useCallback, useEffect, useRef, useState } from 'react';

/** iOS 13+ asks before giving web pages the motion sensor. */
type PermissionApi = { requestPermission?: () => Promise<'granted' | 'denied'> };

const orientationApi = (): PermissionApi | null =>
  typeof window !== 'undefined' && 'DeviceOrientationEvent' in window ? (window.DeviceOrientationEvent as unknown as PermissionApi) : null;

/** Phones / tablets (a finger, not a mouse) – where tilting the device makes sense. */
const isTouchDevice = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;

const clamp = (v: number) => Math.max(-1, Math.min(1, v));

/** How many degrees of tilt make the card turn all the way. */
const RANGE = 22;

/**
 * Tilting the phone moves things (the hero card): calls `onTilt(x, y)` with -1…1 per axis, relative to how the
 * phone was held at the start (and slowly re-centering, so a new holding angle becomes the new "straight").
 * iPhone: the sensor needs a permission asked from a tap → `needsPermission` + `requestPermission()`.
 */
export function useDeviceTilt(onTilt: (x: number, y: number) => void, enabled = true) {
  const api = orientationApi();
  const supported = Boolean(api) && isTouchDevice();
  const askFirst = supported && typeof api?.requestPermission === 'function';
  const [granted, setGranted] = useState(!askFirst);
  const tiltRef = useRef(onTilt);
  useEffect(() => {
    tiltRef.current = onTilt;
  }, [onTilt]);

  useEffect(() => {
    if (!supported || !granted || !enabled) return;
    let base: { x: number; y: number } | null = null;
    const onOrientation = (e: DeviceOrientationEvent) => {
      if (e.beta === null || e.gamma === null) return;
      // Landscape: the axes swap.
      const angle = (screen.orientation?.angle ?? 0) % 180;
      const x = angle === 0 ? e.gamma : angle === 90 ? e.beta : -e.beta;
      const y = angle === 0 ? e.beta : -e.gamma;
      base ??= { x, y };
      // Follow a new holding angle slowly.
      base = { x: base.x + (x - base.x) * 0.02, y: base.y + (y - base.y) * 0.02 };
      tiltRef.current(clamp((x - base.x) / RANGE), clamp((y - base.y) / RANGE));
    };
    window.addEventListener('deviceorientation', onOrientation);
    return () => window.removeEventListener('deviceorientation', onOrientation);
  }, [supported, granted, enabled]);

  const requestPermission = useCallback(async () => {
    if (!askFirst || granted) return;
    try {
      setGranted((await api?.requestPermission?.()) === 'granted');
    } catch {
      // denied / not from a tap – the card still follows the finger
    }
  }, [api, askFirst, granted]);

  return { needsPermission: askFirst && !granted, requestPermission };
}
