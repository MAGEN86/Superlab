import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { AdminHall, AdminHallEntry } from '../../services/appConfig';
import { hallRanking } from './adminFormat';
import { HallPanel } from './HallPanel';

const hero = (name: string) => ({
  name,
  animals: [
    { id: 'lion', emoji: '🦁', nameHe: 'אריה', nameEn: 'lion' },
    { id: 'frog', emoji: '🐸', nameHe: 'צפרדע', nameEn: 'frog' },
  ] as AdminHallEntry['hero']['animals'],
  powers: [],
});
const entry = (n: number, status: AdminHallEntry['status'], duels = 0, wins = 0): AdminHallEntry => ({
  id: `e${n}`,
  user_id: `u${n}`,
  status,
  hero: hero(`גיבור ${n}`),
  nickname: `כינוי ${n}`,
  emoji: '🦊',
  submitted_at: new Date(Date.UTC(2026, 11, 12, 10, n)).toISOString(),
  duels,
  wins,
});

const hallEntry = vi.fn(async (_entry: string, _decision: string) => ({ changed: true, status: 'approved' as const }));
const hallWinner = vi.fn(async (_week: string, _decision: string) => ({ changed: true, text: '👑 אושר' }));
const setChampion = vi.fn(async (_entry: string) => ({ ok: true }));
let hall: AdminHall;
vi.mock('../../hooks/useHeroes', () => ({ useHeroes: () => ({ heroes: [] }) }));
vi.mock('../../services/appConfig', () => ({
  adminApi: {
    hall: async () => hall,
    hallPicture: async () => 'blob:x',
    hallEntry: (e: string, d: string) => hallEntry(e, d),
    hallWinner: (w: string, d: string) => hallWinner(w, d),
    setChampion: (e: string) => setChampion(e),
    removeLabHero: async () => ({ ok: true }),
  },
}));

describe('🏛️ the hall on the admin page', () => {
  it('hallRanking: approved only, enough duels first by win share (tie → more duels → sent first), then the rest by duels', () => {
    const list = [
      entry(1, 'approved', 30, 15), // 50%
      entry(2, 'approved', 12, 9), // 75%
      entry(3, 'approved', 4, 4), // too few duels
      entry(4, 'pending', 50, 50),
      entry(5, 'approved', 9, 1), // too few duels, but more than #3
      entry(6, 'approved', 24, 18), // 75%, more duels than #2
    ];
    expect(hallRanking(list, 10).map((e) => e.id)).toEqual(['e6', 'e2', 'e1', 'e5', 'e3']);
  });

  it('shows what waits, the race and the winners; ✅ on an entry and on the winner ask first', async () => {
    hall = {
      week: '2026-12-11',
      championWeek: '2026-12-04',
      lab: [],
      labMax: 4,
      minDuels: 10,
      credits: 5,
      ready: true,
      entries: [entry(1, 'pending'), entry(2, 'approved', 20, 15), entry(3, 'removed')],
      winners: [{ week: '2026-12-04', entry_id: 'e9', user_id: 'u9', hero: hero('אלוף'), nickname: 'נמר', emoji: '🐯', duels: 12, wins: 9, status: 'pending', decided_at: null }],
    };
    render(<HallPanel users={[]} onOpenUser={() => {}} />);
    const waiting = await screen.findByRole('heading', { name: /מחכים לאישור \(1\)/ });
    const pendingList = waiting.closest('section')!;
    expect(pendingList).toHaveTextContent('גיבור 1');
    expect(screen.getByRole('heading', { name: /המרוץ של השבוע/ }).closest('section')).toHaveTextContent('75%');
    expect(screen.getByRole('heading', { name: /נדחו או הוצאו/ }).closest('section')).toHaveTextContent('גיבור 3');

    fireEvent.click(within(pendingList).getByRole('button', { name: '✅ לאשר' }));
    expect(hallEntry).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '✅ כן' }));
    await waitFor(() => expect(hallEntry).toHaveBeenCalledWith('e1', 'approve'));

    fireEvent.click(await screen.findByRole('button', { name: '✅ לאשר כגיבור השבוע' }));
    fireEvent.click(screen.getByRole('button', { name: '✅ כן' }));
    await waitFor(() => expect(hallWinner).toHaveBeenCalledWith('2026-12-04', 'approve'));
  });

  it('after ✅ the winner waits for the second question: credits or none', async () => {
    hall = {
      week: '2026-12-11',
      championWeek: '2026-12-04',
      lab: [],
      labMax: 4,
      minDuels: 10,
      credits: 5,
      ready: true,
      entries: [],
      winners: [{ week: '2026-12-04', entry_id: 'e9', user_id: 'u9', hero: hero('אלוף'), nickname: 'נמר', emoji: '🐯', duels: 12, wins: 9, status: 'approved', prize: null, decided_at: null }],
    };
    render(<HallPanel users={[]} onOpenUser={() => {}} />);
    expect(await screen.findByRole('heading', { name: /לתת קרדיטים לגיבור השבוע/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '🚫 בלי קרדיטים' }));
    fireEvent.click(screen.getByRole('button', { name: '✅ כן' }));
    await waitFor(() => expect(hallWinner).toHaveBeenCalledWith('2026-12-04', 'nogift'));
  });

  it('🧪 lab heroes are listed apart, and any hall hero can be shown as the winner (asks first)', async () => {
    hall = {
      week: '2026-12-11',
      championWeek: '2026-12-04',
      lab: [{ id: 'l1', hero_id: 'h1', hero: hero('גיבור מעבדה'), submitted_at: '2026-12-12T10:00:00Z', duels: 4, wins: 3 }],
      labMax: 4,
      minDuels: 10,
      credits: 5,
      ready: true,
      entries: [],
      winners: [],
    };
    render(<HallPanel users={[]} onOpenUser={() => {}} />);
    const labSection = (await screen.findByRole('heading', { name: /גיבורי המעבדה \(1 מתוך 4\)/ })).closest('section')!;
    expect(labSection).toHaveTextContent('גיבור מעבדה');
    expect(screen.getByText(/אין כרגע מנצח בראש ההיכל/)).toBeInTheDocument();
    fireEvent.click(within(labSection).getByRole('button', { name: '👑 להציג כמנצח' }));
    expect(setChampion).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '✅ כן' }));
    await waitFor(() => expect(setChampion).toHaveBeenCalledWith('l1'));
  });
});
