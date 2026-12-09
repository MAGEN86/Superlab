import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LabLoader } from './LabLoader';
import { stepsPercent, TUBE_MAX, tubePercent } from './tubeProgress';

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

describe('stepsPercent', () => {
  it('each finished step is its share; the step under way never reaches the next share; all done = full', () => {
    expect(stepsPercent(0, 7, 0, 13_000)).toBe(0);
    expect(stepsPercent(2, 7, 0, 13_000)).toBeCloseTo((2 / 7) * 100);
    const slowStep = stepsPercent(2, 7, 10 * 60_000, 13_000);
    expect(slowStep).toBeLessThan((3 / 7) * 100); // never goes back when step 3 finishes
    expect(stepsPercent(6, 7, 10 * 60_000, 13_000)).toBeLessThan(100);
    expect(stepsPercent(7, 7, 0, 13_000)).toBe(100);
    expect(stepsPercent(0, 1, 4_000, 16_000)).toBeCloseTo(tubePercent(4_000, 16_000)); // one step = the hero's tube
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

  it('fills by real steps: a finished step moves the tube on', () => {
    vi.useFakeTimers();
    const { rerender } = render(<LabLoader emojis={['🦜', '🦌']} expectedMs={13_000} steps={{ done: 1, total: 5 }} />);
    const fill = () => parseFloat((screen.getByTestId('lab-tube').firstChild as HTMLElement).style.width);
    expect(fill()).toBeCloseTo(20);
    act(() => vi.advanceTimersByTime(60_000));
    expect(fill()).toBeLessThan(40);
    rerender(<LabLoader emojis={['🦜', '🦌']} expectedMs={13_000} steps={{ done: 3, total: 5 }} />);
    act(() => vi.advanceTimersByTime(200));
    expect(fill()).toBeGreaterThanOrEqual(60);
  });
});
