import { describe, expect, it } from 'vitest';
import { createRng } from './random';
import { canMove, correctPrefix, extendPath, generateMaze, mazeSizeOf, solveMaze, WALL } from './maze';

/** Every cell reachable from the start, and walls agree on both sides. */
function reachable(maze: ReturnType<typeof generateMaze>): number {
  const seen = new Set([maze.start]);
  const queue = [maze.start];
  while (queue.length) {
    const cell = queue.shift()!;
    for (const next of [cell - maze.cols, cell + 1, cell + maze.cols, cell - 1]) {
      if (!seen.has(next) && canMove(maze, cell, next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return seen.size;
}

describe('maze', () => {
  it('builds a perfect maze: all cells connected, no loops, consistent walls', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const maze = generateMaze(9, 9, createRng(seed));
      expect(reachable(maze)).toBe(81);
      // A perfect maze (a tree) has exactly cells - 1 openings.
      let openings = 0;
      for (let cell = 0; cell < 81; cell++) {
        if (canMove(maze, cell, cell + 1) && cell % 9 !== 8) openings++;
        if (canMove(maze, cell, cell + 9)) openings++;
        if (cell % 9 !== 8) expect(canMove(maze, cell, cell + 1)).toBe(canMove(maze, cell + 1, cell));
      }
      expect(openings).toBe(80);
    }
  });

  it('starts top-right, ends bottom-left, keeps the outer border closed', () => {
    const maze = generateMaze(6, 6, createRng(3));
    expect(maze.start).toBe(5);
    expect(maze.end).toBe(30);
    for (let c = 0; c < 6; c++) {
      expect(maze.walls[c] & WALL.N).toBeTruthy();
      expect(maze.walls[30 + c] & WALL.S).toBeTruthy();
    }
    expect(canMove(maze, 5, 6)).toBe(false); // no wrapping to the next row
  });

  it('solves from start to end through open neighbours only', () => {
    const maze = generateMaze(12, 12, createRng(7));
    const path = solveMaze(maze);
    expect(path[0]).toBe(maze.start);
    expect(path.at(-1)).toBe(maze.end);
    for (let i = 1; i < path.length; i++) expect(canMove(maze, path[i - 1], path[i])).toBe(true);
  });

  it('extends, bridges straight runs, cuts back and refuses walls', () => {
    const maze = generateMaze(6, 6, createRng(11));
    const solution = solveMaze(maze);
    let path = [maze.start];
    path = extendPath(maze, path, solution[1]);
    expect(path).toEqual(solution.slice(0, 2));
    // Touching the start again cuts the line back.
    expect(extendPath(maze, path, maze.start)).toEqual([maze.start]);
    // A cell that is not reachable in a straight open line leaves the line as it is.
    const far = maze.end;
    expect(extendPath(maze, [maze.start], far)).toEqual([maze.start]);
    // A straight open run is filled in step by step.
    const run = solution.slice(0, 3);
    const straight = run[2] - run[1] === run[1] - run[0];
    if (straight) expect(extendPath(maze, [maze.start], run[2])).toEqual(run);
    // A straight stroke through a wall stops at the wall.
    const blocked = generateMaze(6, 6, createRng(5));
    const row0 = extendPath(blocked, [blocked.start], 0);
    expect(row0[0]).toBe(blocked.start);
    for (let i = 1; i < row0.length; i++) expect(canMove(blocked, row0[i - 1], row0[i])).toBe(true);
    if (row0.length < 6) expect(canMove(blocked, row0.at(-1)!, row0.at(-1)! - 1)).toBe(false);
    expect(correctPrefix(solution, [solution[0], solution[1], -1])).toBe(2);
  });

  it('a moving finger never jumps back through a wall onto an older part of the line', () => {
    // Find a maze and two cells of the solution that are neighbours on the grid but split by a wall.
    for (let seed = 1; seed < 200; seed++) {
      const maze = generateMaze(6, 6, createRng(seed));
      const way = solveMaze(maze);
      for (let j = 2; j < way.length; j++) {
        for (let i = 0; i < j - 1; i++) {
          const a = way[i];
          const b = way[j];
          const neighbours = Math.abs(a - b) === 6 || (Math.abs(a - b) === 1 && Math.floor(a / 6) === Math.floor(b / 6));
          if (!neighbours || canMove(maze, a, b)) continue;
          const line = way.slice(0, j + 1);
          expect(extendPath(maze, line, a, false)).toEqual(line); // moving: no jump
          expect(extendPath(maze, line, a, true)).toEqual(way.slice(0, i + 1)); // new touch: back to there
          // Walking back one step along the line still works while moving.
          expect(extendPath(maze, line, way[j - 1], false)).toEqual(way.slice(0, j));
          return;
        }
      }
    }
    throw new Error('no maze with a wall between two parts of the way');
  });

  it('maps levels to sizes', () => {
    expect(mazeSizeOf('easy')).toBe(6);
    expect(mazeSizeOf('medium')).toBe(9);
    expect(mazeSizeOf('hard')).toBe(12);
  });
});
