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
});
