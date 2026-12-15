import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Hero } from '../types/hero';
import { Home } from './Home';

const hero = (id: string) => ({ id, imageUrl: `data:image/png;base64,${id}` }) as Hero;

describe('home page', () => {
  it('has the two doors: into the lab and to my superheroes', () => {
    const onLab = vi.fn();
    const onGallery = vi.fn();
    render(<Home heroes={[]} onLab={onLab} onGallery={onGallery} />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('מעבדת גיבורי-העל');
    fireEvent.click(screen.getByRole('button', { name: /כניסה למעבדה/ }));
    expect(onLab).toHaveBeenCalledOnce();
    const heroesDoor = screen.getByRole('button', { name: /גיבורי-העל שלי/ });
    expect(heroesDoor).toHaveTextContent('בואו ניצור את הראשון!');
    fireEvent.click(heroesDoor);
    expect(onGallery).toHaveBeenCalledOnce();
  });

  it('shows how many heroes there are and peeks at the newest three', () => {
    const { container } = render(<Home heroes={['a', 'b', 'c', 'd'].map(hero)} onLab={() => {}} onGallery={() => {}} />);
    expect(screen.getByRole('button', { name: /גיבורי-העל שלי/ })).toHaveTextContent('4 גיבורים מחכים לכם');
    expect(container.querySelectorAll('img')).toHaveLength(3);
  });

  it('one hero is said in the singular', () => {
    render(<Home heroes={[hero('a')]} onLab={() => {}} onGallery={() => {}} />);
    expect(screen.getByRole('button', { name: /גיבורי-העל שלי/ })).toHaveTextContent('גיבור אחד מחכה לכם');
  });

  it('🏛️ the Hall of Heroes door shows only when the hall is open, and opens it', () => {
    const { rerender } = render(<Home heroes={[]} onLab={() => {}} onGallery={() => {}} onStories={() => {}} />);
    expect(screen.queryByRole('button', { name: /היכל הגיבורים/ })).toBeNull();
    const onHall = vi.fn();
    rerender(<Home heroes={[]} onLab={() => {}} onGallery={() => {}} onStories={() => {}} onHall={onHall} />);
    const door = screen.getByRole('button', { name: /היכל הגיבורים/ });
    expect(door).toHaveTextContent('גיבורים מכל המעבדות!');
    fireEvent.click(door);
    expect(onHall).toHaveBeenCalledOnce();
  });
});
