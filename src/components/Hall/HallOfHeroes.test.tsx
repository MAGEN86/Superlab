import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as hallService from '../../services/hall';
import { resetStorageForTests, saveHero } from '../../services/storage';
import type { Hero } from '../../types/hero';
import { HallOfHeroes } from './HallOfHeroes';

const hero = (id: string, name: string): Hero =>
  ({
    id,
    name,
    animals: [
      { id: 'lion', nameHe: 'אריה', nameEn: 'lion', emoji: '🦁' },
      { id: 'frog', nameHe: 'צפרדע', nameEn: 'frog', emoji: '🐸' },
    ],
    powers: ['עף מהר'],
    imageUrl: 'data:image/jpeg;base64,/9j/4AAQ',
    isMock: false,
  }) as Hero;

describe('🏛️ Hall of Heroes screen (demo hall)', () => {
  beforeEach(() => {
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo; // jsdom has no scrolling
    resetStorageForTests();
    saveHero(hero('a', 'אריה-צפרדע'));
    saveHero(hero('b', 'צפרדע-על'));
  });

  it('back on the screen, the hall is loaded again (a hero approved meanwhile shows up)', async () => {
    const spy = vi.spyOn(hallService, 'loadHall');
    render(<HallOfHeroes heroes={[]} profile={{}} onEditProfile={() => {}} onCreateHero={() => {}} onBack={() => {}} />);
    await screen.findByRole('button', { name: 'להגדיל את צפרדע-על' });
    const before = spy.mock.calls.length;
    document.dispatchEvent(new Event('visibilitychange'));
    expect(spy.mock.calls.length).toBe(before + 1);
    spy.mockRestore();
  });

  it('without a nickname: asks for one first (opens the profile)', async () => {
    const onEditProfile = vi.fn();
    render(<HallOfHeroes heroes={[hero('a', 'אריה-צפרדע')]} profile={{}} onEditProfile={onEditProfile} onCreateHero={() => {}} onBack={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: /להציג גיבור שלי/ }));
    const dialog = screen.getByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /לבחור כינוי/ }));
    expect(onEditProfile).toHaveBeenCalledOnce();
  });

  it('shows a hero of mine from inside the hall, then any hero opens big with arrows', async () => {
    const heroes = [hero('a', 'אריה-צפרדע'), hero('b', 'צפרדע-על')];
    render(<HallOfHeroes heroes={heroes} profile={{ name: 'ד״ר נמר', emoji: '🐯' }} onEditProfile={() => {}} onCreateHero={() => {}} onBack={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: /להציג גיבור שלי/ }));
    fireEvent.click(screen.getByRole('button', { name: 'להציג את אריה-צפרדע בהיכל' }));
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: /כן, להציג/ }));
    expect(await screen.findByText('🎉 אריה-צפרדע מוצג בהיכל!')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'להגדיל את צפרדע-על' }));
    const big = screen.getByRole('dialog');
    expect(within(big).getByRole('heading')).toHaveTextContent('צפרדע-על');
    expect(within(big).getByRole('button', { name: /דיווח/ })).toBeInTheDocument();
    fireEvent.click(within(big).getByRole('button', { name: 'הגיבור הבא' }));
    expect(within(screen.getByRole('dialog')).getByRole('heading')).toHaveTextContent('אריה-צפרדע');
    // My own hero: no report button
    expect(within(screen.getByRole('dialog')).queryByRole('button', { name: /דיווח/ })).toBeNull();
    fireEvent.keyDown(window, { key: 'Escape' });
  });

  it('from a hero’s card: that hero is offered at once; without a nickname – after the nickname is picked', async () => {
    const card = hero('b', 'צפרדע-על');
    const props = { heroes: [card], onEditProfile: () => {}, onCreateHero: () => {}, onBack: () => {}, initialHero: card };
    const { rerender } = render(<HallOfHeroes {...props} profile={{}} />);
    expect(screen.getByRole('alertdialog')).toHaveTextContent('צריך קודם כינוי');
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: /לבחור כינוי/ }));
    // The child picked a nickname in the profile → the card's hero is offered.
    rerender(<HallOfHeroes {...props} profile={{ name: 'ברק', emoji: '⚡' }} />);
    const offer = await screen.findByRole('alertdialog');
    expect(offer).toHaveTextContent('להציג את צפרדע-על?');
    expect(offer).toHaveTextContent('⚡ ברק');
    fireEvent.click(within(offer).getByRole('button', { name: /כן, להציג/ }));
    expect(await screen.findByText('🎉 צפרדע-על מוצג בהיכל!')).toBeInTheDocument();
  });
});
