import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as hallService from '../../services/hall';
import { resetDemoDuelsForTests } from '../../services/hall';
import { HallDuel } from './HallDuel';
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

const open = () => render(<HallOfHeroes heroes={[]} profile={{ name: 'ד״ר נמר' }} onEditProfile={() => {}} onCreateHero={() => {}} onBack={() => {}} />);

describe('⚔️ hall duel (demo hall)', () => {
  beforeEach(() => {
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo; // jsdom has no scrolling
    resetStorageForTests();
    resetDemoDuelsForTests();
  });

  it('two heroes + a battle question; a tap picks one, then the next duel', async () => {
    saveHero(hero('a', 'אריה-צפרדע'));
    saveHero(hero('b', 'צפרדע-על'));
    open();
    fireEvent.click(await screen.findByRole('button', { name: /לדו-קרב/ }));
    const fighters = await screen.findAllByRole('button', { name: /^לבחור את/ });
    expect(fighters).toHaveLength(2);
    expect(screen.getByRole('heading', { name: /\?/ })).toBeInTheDocument();
    expect(screen.getByText(/עוד 20 קרבות/)).toBeInTheDocument();
    fireEvent.click(fighters[0]);
    expect(fighters[1]).toBeDisabled(); // one pick per duel
    const next = await screen.findByRole('button', { name: /לקרב הבא/ });
    expect(await screen.findByText(/עוד 19 קרבות/)).toBeInTheDocument();
    expect(next).toBeEnabled();
    fireEvent.click(next);
    expect(await screen.findAllByRole('button', { name: /^לבחור את/ })).toHaveLength(2);
  });

  it('the demo hall never stops: after 20 picks the counter starts again (local testing goes on)', async () => {
    saveHero(hero('a', 'אריה-צפרדע'));
    saveHero(hero('b', 'צפרדע-על'));
    open();
    fireEvent.click(await screen.findByRole('button', { name: /לדו-קרב/ }));
    for (let i = 0; i < 20; i++) {
      await screen.findByText(new RegExp(`עוד ${20 - i} קרבות`)); // the new duel is in (not the last one's cards)
      fireEvent.click((await screen.findAllByRole('button', { name: /^לבחור את/ }))[0]);
      const next = await screen.findByRole('button', { name: /לקרב הבא/ });
      await vi.waitFor(() => expect(next).toBeEnabled());
      fireEvent.click(next);
    }
    // a fresh duel to pick in, and the count is back at 20
    await vi.waitFor(() => expect(screen.getAllByRole('button', { name: /^לבחור את/ })[0]).toBeEnabled());
    expect(screen.getByText(/עוד 20 קרבות/)).toBeInTheDocument();
    expect(screen.queryByText(/נתראה מחר/)).toBeNull();
  });

  it('the real hall after 20 picks: "see you tomorrow" and the way back – no duel', async () => {
    vi.spyOn(hallService, 'drawDuel').mockResolvedValue({ duel: null, left: 0, done: true });
    saveHero(hero('a', 'אריה-צפרדע'));
    saveHero(hero('b', 'צפרדע-על'));
    const onBack = vi.fn();
    render(<HallDuel onBack={onBack} />);
    expect(await screen.findByText(/נתראה מחר/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^לבחור את/ })).toBeNull();
    fireEvent.click(screen.getAllByRole('button', { name: /חזרה להיכל/ }).at(-1)!);
    expect(onBack).toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it('fewer than two heroes in the hall → no duel button', async () => {
    saveHero(hero('a', 'אריה-צפרדע'));
    open();
    expect(await screen.findByRole('button', { name: 'להגדיל את אריה-צפרדע' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /לדו-קרב/ })).toBeNull();
  });
});
