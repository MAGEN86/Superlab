import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LabLoader } from './LabLoader';
import { TUBE_MAX, tubePercent } from './tubeProgress';

describe('tubePercent', () => {
  it('fills fast at first, then slower, and never reaches TUBE_MAX', () => {
    expect(tubePercent(0, 16_000)).toBe(0);
    const early = tubePercent(4_000, 16_000);
    const next = tubePercent(8_000, 16_000);
    const late = tubePercent(60_000, 16_000);
    expect(early).toBeGreaterThan(30);
    expect(next).toBeGreaterThan(early);
    expect(next - early).toBeLessThan(early); // the next 4 s add less than the first 4 s
    expect(late).toBeLessThan(TUBE_MAX);
    expect(tubePercent(10 * 60_000, 16_000)).toBeLessThanOrEqual(TUBE_MAX);
  });
});

describe('LabLoader tube', () => {
  afterEach(() => vi.useRealTimers());

  it('shows a filling tube only when a wait time is given', () => {
    vi.useFakeTimers();
    const { rerender } = render(<LabLoader emojis={['🦜', '🦌']} />);
    expect(screen.queryByTestId('lab-tube')).toBeNull();

    rerender(<LabLoader emojis={['🦜', '🦌']} expectedMs={16_000} />);
    const fill = () => (screen.getByTestId('lab-tube').firstChild as HTMLElement).style.width;
    expect(fill()).toBe('0%');
    act(() => vi.advanceTimersByTime(8_000));
    expect(parseFloat(fill())).toBeGreaterThan(50);
    expect(parseFloat(fill())).toBeLessThan(TUBE_MAX);
  });
});
