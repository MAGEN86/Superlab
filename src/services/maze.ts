import type { MessageKey } from '../i18n';
/**
 * Hero maze: a "perfect" maze (exactly one way between any two cells) made by a randomized depth-first search.
 * Pure logic, unit tested. Cells are numbered row by row: index = row * cols + col (physical layout, col 0 = left).
 * Hebrew readers start on the RIGHT: the hero starts at the top-right corner, the goal waits at the bottom-left.
 */

export type MazeLevel = 'easy' | 'medium' | 'hard';

export const MAZE_LEVELS: readonly { id: MazeLevel; size: number; emoji: string; label: MessageKey }[] = [
  { id: 'easy', size: 6, emoji: '🐣', label: 'level.small' },
  { id: 'medium', size: 9, emoji: '🦊', label: 'level.medium' },
  { id: 'hard', size: 12, emoji: '🦁', label: 'level.big' },
];

/** What waits at the end of the maze (the name has the definite article: "להגיע אל היהלום" / "get to the diamond"). */
export const MAZE_GOALS: readonly { emoji: string; name: MessageKey }[] = [
  { emoji: '💎', name: 'goal.diamond' },
  { emoji: '🏆', name: 'goal.cup' },
  { emoji: '🎁', name: 'goal.gift' },
  { emoji: '🍦', name: 'goal.iceCream' },
  { emoji: '⭐', name: 'goal.star' },
  { emoji: '🍩', name: 'goal.donut' },
];

/** Wall bits per cell (set = there is a wall on that side). */
export const WALL = { N: 1, E: 2, S: 4, W: 8 } as const;

export interface Maze {
  cols: number;
  rows: number;
  /** walls[cell] = bit mask of WALL. */
  walls: number[];
  start: number;
  end: number;
}

export const mazeSizeOf = (level: MazeLevel): number => MAZE_LEVELS.find((l) => l.id === level)?.size ?? 6;

const DIRS = [
  { dc: 0, dr: -1, wall: WALL.N, opposite: WALL.S },
  { dc: 1, dr: 0, wall: WALL.E, opposite: WALL.W },
  { dc: 0, dr: 1, wall: WALL.S, opposite: WALL.N },
  { dc: -1, dr: 0, wall: WALL.W, opposite: WALL.E },
] as const;

export function generateMaze(cols: number, rows: number, random: () => number = Math.random): Maze {
  const count = cols * rows;
  const walls = new Array<number>(count).fill(WALL.N | WALL.E | WALL.S | WALL.W);
  const visited = new Array<boolean>(count).fill(false);
  const start = cols - 1; // top-right
  const end = (rows - 1) * cols; // bottom-left
  const stack = [start];
  visited[start] = true;
  while (stack.length) {
    const cell = stack[stack.length - 1];
    const col = cell % cols;
    const row = Math.floor(cell / cols);
    const options = DIRS.filter(({ dc, dr }) => {
      const c = col + dc;
      const r = row + dr;
      return c >= 0 && c < cols && r >= 0 && r < rows && !visited[r * cols + c];
    });
    if (!options.length) {
      stack.pop();
      continue;
    }
    const dir = options[Math.floor(random() * options.length)];
    const next = (row + dir.dr) * cols + col + dir.dc;
    walls[cell] &= ~dir.wall;
    walls[next] &= ~dir.opposite;
    visited[next] = true;
    stack.push(next);
  }
  return { cols, rows, walls, start, end };
}

/** True when `a` and `b` are neighbours with no wall between them. */
export function canMove(maze: Maze, a: number, b: number): boolean {
  const { cols, rows, walls } = maze;
  if (a < 0 || b < 0 || a >= cols * rows || b >= cols * rows) return false;
  const dc = (b % cols) - (a % cols);
  const dr = Math.floor(b / cols) - Math.floor(a / cols);
  const dir = DIRS.find((d) => d.dc === dc && d.dr === dr);
  return !!dir && (walls[a] & dir.wall) === 0;
}

/** The one way from the start to the end (cell indices, both included). */
export function solveMaze(maze: Maze): number[] {
  const { cols, rows, start, end } = maze;
  const from = new Array<number>(cols * rows).fill(-1);
  from[start] = start;
  const queue = [start];
  while (queue.length) {
    const cell = queue.shift()!;
    if (cell === end) break;
    for (const { dc, dr } of DIRS) {
      const c = (cell % cols) + dc;
      const r = Math.floor(cell / cols) + dr;
      const next = r * cols + c;
      if (c < 0 || c >= cols || r < 0 || r >= rows || from[next] !== -1 || !canMove(maze, cell, next)) continue;
      from[next] = cell;
      queue.push(next);
    }
  }
  const path = [end];
  while (path[0] !== start) path.unshift(from[path[0]]);
  return path;
}

/**
 * The child's line after touching `cell`.
 * - A cell on the line: with `jumpBack` (a NEW touch) the line is cut there. While the finger is moving it is cut only
 *   when the finger really walks back along the line (straight back, through open passages) – a finger that slips
 *   through a wall onto an older part of the line changes nothing, so the hero never jumps.
 * - A free neighbour of the line's end → one step forward; a cell further away in a straight line (a fast finger)
 *   → the steps toward it, up to the first wall. Otherwise unchanged.
 */
export function extendPath(maze: Maze, path: readonly number[], cell: number, jumpBack = true): number[] {
  const at = path.indexOf(cell);
  if (at >= 0) return jumpBack ? path.slice(0, at + 1) : retrace(maze, path, cell);
  const last = path[path.length - 1];
  const { cols } = maze;
  const sameRow = Math.floor(cell / cols) === Math.floor(last / cols);
  const sameCol = cell % cols === last % cols;
  if (!sameRow && !sameCol) return [...path];
  const step = sameRow ? Math.sign(cell - last) : Math.sign(cell - last) * cols;
  const next = [...path];
  let current = last;
  while (current !== cell) {
    const target = current + step;
    // A wall on the way: go as far as the finger could (up to the wall).
    if (!canMove(maze, current, target) || next.includes(target)) return next;
    next.push(target);
    current = target;
  }
  return next;
}

/** How many cells of the child's line follow the real way (from the start) – for the "💡 רמז" button. */
export function correctPrefix(solution: readonly number[], path: readonly number[]): number {
  let i = 0;
  while (i < path.length && i < solution.length && path[i] === solution[i]) i++;
  return i;
}

/** Walking back along the line in a straight run: cut it there. Anything else (through a wall, off the line) → unchanged. */
function retrace(maze: Maze, path: readonly number[], cell: number): number[] {
  const { cols } = maze;
  let k = path.length - 1;
  const last = path[k];
  if (cell === last) return [...path];
  const sameRow = Math.floor(cell / cols) === Math.floor(last / cols);
  const sameCol = cell % cols === last % cols;
  if (!sameRow && !sameCol) return [...path];
  const step = sameRow ? Math.sign(cell - last) : Math.sign(cell - last) * cols;
  let current = last;
  while (current !== cell) {
    const target = current + step;
    if (k === 0 || path[k - 1] !== target || !canMove(maze, current, target)) return [...path];
    k--;
    current = target;
  }
  return path.slice(0, k + 1);
}
