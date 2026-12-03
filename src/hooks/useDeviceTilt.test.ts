import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useDeviceTilt } from './useDeviceTilt';

const tiltPhone = (beta: number, gamma: number) =>
  act(() => {
    window.dispatchEvent(Object.assign(new Event('deviceorientation'), { beta, gamma }));
  });

function fakePhone(requestPermission?: () => Promise<'granted' | 'denied'>) {
  vi.stubGlobal('DeviceOrientationEvent', Object.assign(class {}, requestPermission ? { requestPermission } : {}));
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('coarse'), addEventListener() {}, removeEventListener() {} }));
}

afterEach(() => vi.unstubAllGlobals());

describe('useDeviceTilt', () => {
  it('tilting the phone (from how it was first held) moves the card; it stays within -1…1', () => {
    fakePhone();
    const onTilt = vi.fn();
    renderHook(() => useDeviceTilt(onTilt));
    tiltPhone(40, 0); // first reading = "straight"
    expect(onTilt).toHaveBeenLastCalledWith(0, 0);
    tiltPhone(40, 11); // lean right
    const [x, y] = onTilt.mock.lastCall!;
    expect(x).toBeGreaterThan(0.3);
    expect(Math.abs(y)).toBeLessThan(0.05);
    tiltPhone(40, 90); // far past the range
    expect(onTilt.mock.lastCall![0]).toBeLessThanOrEqual(1);
  });

  it('does nothing on a computer (mouse) or when switched off', () => {
    vi.stubGlobal('DeviceOrientationEvent', class {});
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const onTilt = vi.fn();
    renderHook(() => useDeviceTilt(onTilt));
    tiltPhone(10, 10);
    expect(onTilt).not.toHaveBeenCalled();

    fakePhone();
    renderHook(() => useDeviceTilt(onTilt, false));
    tiltPhone(10, 10);
    expect(onTilt).not.toHaveBeenCalled();
  });

  it('iPhone: waits for the permission (asked from a tap), then follows the phone', async () => {
    const ask = vi.fn().mockResolvedValue('granted' as const);
    fakePhone(ask);
    const onTilt = vi.fn();
    const { result } = renderHook(() => useDeviceTilt(onTilt));
    expect(result.current.needsPermission).toBe(true);
    tiltPhone(10, 10);
    expect(onTilt).not.toHaveBeenCalled();
    await act(() => result.current.requestPermission());
    expect(ask).toHaveBeenCalledOnce();
    expect(result.current.needsPermission).toBe(false);
    tiltPhone(10, 10);
    expect(onTilt).toHaveBeenCalled();
  });
});
