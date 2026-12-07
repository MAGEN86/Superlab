import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as mazeModule from '../../services/maze';
import type { Hero } from '../../types/hero';
import { MazeBoard } from './MazeBoard';

const hero = { id: 'h1', name: 'תוכי-צבי', imageUrl: 'data:image/png;base64,AAAA' } as Hero;

afterEach(() => vi.restoreAllMocks());

describe('MazeBoard', () => {
  it('walks the maze with the arrow keys, ignores walls and celebrates at the goal', () => {
    let built: mazeModule.Maze | undefined;
    const real = mazeModule.generateMaze;
    vi.spyOn(mazeModule, 'generateMaze').mockImplementation((c, r) => (built = real(c, r)));
    render(<MazeBoard hero={hero} />);
    const board = screen.getByRole('application');
    expect(board).toHaveClass('touch-none');
    const maze = built!;
    const way = mazeModule.solveMaze(maze);
    const key = (from: number, to: number) =>
      to - from === -maze.cols ? 'ArrowUp' : to - from === maze.cols ? 'ArrowDown' : to - from === 1 ? 'ArrowRight' : 'ArrowLeft';
    // A step into the outer wall (up from the start) does nothing.
    fireEvent.keyDown(board, { key: 'ArrowUp' });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    for (let i = 1; i < way.length; i++) fireEvent.keyDown(board, { key: key(way[i - 1], way[i]) });
    expect(screen.getByRole('status')).toHaveTextContent('כל הכבוד');
    expect(board).not.toHaveClass('touch-none');
  });

  it('switches maze sizes', () => {
    let size = 0;
    const real = mazeModule.generateMaze;
    vi.spyOn(mazeModule, 'generateMaze').mockImplementation((c, r) => {
      size = c;
      return real(c, r);
    });
    render(<MazeBoard hero={hero} />);
    expect(size).toBe(6);
    fireEvent.click(screen.getByRole('button', { name: /גדול/ }));
    expect(size).toBe(12);
  });
});
