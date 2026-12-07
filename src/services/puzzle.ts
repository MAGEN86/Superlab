import type { MessageKey } from '../i18n';
/**
 * Hero jigsaw ("swap puzzle"): the hero picture cut into a size × size grid.
 * `tiles[position] = piece` – the board is solved when every piece sits at its own position.
 * Pure functions (no DOM) so they are unit tested; PuzzleBoard does the drawing.
 */

export type PuzzleLevel = 'easy' | 'medium' | 'hard';

export const PUZZLE_LEVELS: readonly { id: PuzzleLevel; size: number; emoji: string; label: MessageKey }[] = [
  { id: 'easy', size: 3, emoji: '🐣', label: 'level.easy' },
  { id: 'medium', size: 4, emoji: '🦊', label: 'level.medium' },
  { id: 'hard', size: 5, emoji: '🦁', label: 'level.hard' },
];

export const sizeOf = (level: PuzzleLevel): number => PUZZLE_LEVELS.find((l) => l.id === level)?.size ?? 3;

/** A shuffled board where NO piece starts in its own place (so every piece needs a move). */
export function shuffleTiles(count: number, random: () => number = Math.random): number[] {
  if (count < 2) return Array.from({ length: count }, (_, i) => i);
  for (let attempt = 0; attempt < 100; attempt++) {
    const tiles = Array.from({ length: count }, (_, i) => i);
    for (let i = count - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
    }
    if (correctCount(tiles) === 0) return tiles;
  }
  // Fallback: a cyclic shift never leaves a piece in place.
  return Array.from({ length: count }, (_, i) => (i + 1) % count);
}

/** Swap the pieces at two positions (returns a new array). */
export function swapTiles(tiles: readonly number[], a: number, b: number): number[] {
  const next = [...tiles];
  [next[a], next[b]] = [next[b], next[a]];
  return next;
}

export const isInPlace = (tiles: readonly number[], position: number): boolean => tiles[position] === position;

export const correctCount = (tiles: readonly number[]): number => tiles.filter((piece, pos) => piece === pos).length;

export const isSolved = (tiles: readonly number[]): boolean => tiles.length > 0 && correctCount(tiles) === tiles.length;

/** CSS background-position of one piece (percentages, so it scales with the board). */
export function piecePosition(piece: number, size: number): string {
  const col = piece % size;
  const row = Math.floor(piece / size);
  const step = size > 1 ? 100 / (size - 1) : 0;
  return `${col * step}% ${row * step}%`;
}
