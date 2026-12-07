import { describe, expect, it } from 'vitest';
import { createRng } from './random';
import { correctCount, isInPlace, isSolved, piecePosition, shuffleTiles, sizeOf, swapTiles } from './puzzle';

describe('puzzle', () => {
  it('shuffles into a full permutation with no piece in place', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const tiles = shuffleTiles(16, createRng(seed));
      expect([...tiles].sort((a, b) => a - b)).toEqual(Array.from({ length: 16 }, (_, i) => i));
      expect(correctCount(tiles)).toBe(0);
      expect(isSolved(tiles)).toBe(false);
    }
  });

  it('falls back to a cyclic shift when the random source never helps', () => {
    const tiles = shuffleTiles(4, () => 0.999999);
    expect(correctCount(tiles)).toBe(0);
  });

  it('swaps without changing the original and detects a solved board', () => {
    const tiles = [1, 0, 2, 3];
    const next = swapTiles(tiles, 0, 1);
    expect(tiles).toEqual([1, 0, 2, 3]);
    expect(next).toEqual([0, 1, 2, 3]);
    expect(isSolved(next)).toBe(true);
    expect(isInPlace(tiles, 2)).toBe(true);
    expect(isInPlace(tiles, 0)).toBe(false);
  });

  it('maps levels to grid sizes and pieces to background positions', () => {
    expect(sizeOf('easy')).toBe(3);
    expect(sizeOf('medium')).toBe(4);
    expect(sizeOf('hard')).toBe(5);
    expect(piecePosition(0, 3)).toBe('0% 0%');
    expect(piecePosition(8, 3)).toBe('100% 100%');
    expect(piecePosition(5, 3)).toBe('100% 50%');
  });
});
