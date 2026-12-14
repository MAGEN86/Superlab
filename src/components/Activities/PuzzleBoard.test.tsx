import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Hero } from '../../types/hero';
import { PuzzleBoard } from './PuzzleBoard';

const hero = { id: 'h1', name: 'תוכי-צבי', imageUrl: 'data:image/png;base64,AAAA' } as Hero;

describe('PuzzleBoard', () => {
  it('shows a 3×3 shuffled board and switches levels', () => {
    render(<PuzzleBoard hero={hero} />);
    expect(screen.getAllByRole('button', { name: /^חלק/ })).toHaveLength(9);
    expect(screen.getByText(/0 מתוך 9 במקום/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /בינוני/ }));
    expect(screen.getAllByRole('button', { name: /^חלק/ })).toHaveLength(16);
  });

  it('swaps two pieces picked with the keyboard and counts the move', () => {
    render(<PuzzleBoard hero={hero} />);
    const [first, second] = screen.getAllByRole('button', { name: /^חלק/ });
    fireEvent.click(first, { detail: 0 });
    expect(first).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(second, { detail: 0 });
    expect(screen.getByText(/1 מהלכים/)).toBeInTheDocument();
  });

  it('shows the whole picture only while the peek button is held down – the label never changes', () => {
    const { container } = render(<PuzzleBoard hero={hero} />);
    const peek = screen.getByRole('button', { name: 'להציץ בתמונה' });
    const overlay = () => container.querySelector('img[aria-hidden]');
    expect(overlay()).toBeNull();
    fireEvent.pointerDown(peek, { button: 0, pointerId: 1 });
    expect(overlay()).not.toBeNull();
    expect(peek).toHaveTextContent('להציץ בתמונה');
    fireEvent.pointerUp(peek, { pointerId: 1 });
    expect(overlay()).toBeNull();
    fireEvent.keyDown(peek, { key: ' ' });
    expect(overlay()).not.toBeNull();
    fireEvent.keyUp(peek, { key: ' ' });
    expect(overlay()).toBeNull();
  });

  it('lets a finger scroll the page over the board once the puzzle is solved', () => {
    render(<PuzzleBoard hero={hero} />);
    const board = screen.getByRole('group', { name: /פאזל של/ });
    expect(board).toHaveClass('touch-none');
    const tiles = () =>
      screen.getAllByRole('button', { name: /^חלק/ }).sort((a, b) => Number(a.dataset.pos) - Number(b.dataset.pos));
    const pieceOf = (el: HTMLElement) => Number(/\d+/.exec(el.getAttribute('aria-label') ?? '')?.[0]) - 1;
    for (let k = 0; k < 9; k++) {
      const now = tiles();
      const pos = now.findIndex((el, i) => pieceOf(el) !== i);
      if (pos < 0) break;
      const from = now.findIndex((el) => pieceOf(el) === pos);
      fireEvent.click(now[pos], { detail: 0 });
      fireEvent.click(now[from], { detail: 0 });
    }
    expect(screen.getByRole('status')).toHaveTextContent('כל הכבוד');
    expect(board).not.toHaveClass('touch-none');
  });
});
