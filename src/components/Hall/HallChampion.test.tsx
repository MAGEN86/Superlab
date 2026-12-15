import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setCrownForTests } from '../../services/appConfig';
import { resetStorageForTests, saveHero } from '../../services/storage';
import type { Hero } from '../../types/hero';
import { AccountChip } from '../ui/AccountChip';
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

describe('👑 hall champion + crown', () => {
  beforeEach(() => {
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
    resetStorageForTests();
  });

  it("last week's hero sits at the top of the hall with its win share", async () => {
    saveHero(hero('a', 'אריה-צפרדע'));
    render(<HallOfHeroes heroes={[]} profile={{ name: 'ד״ר נמר' }} onEditProfile={() => {}} onCreateHero={() => {}} onBack={() => {}} />);
    const card = await screen.findByRole('region', { name: /גיבור ההיכל של השבוע שעבר/ });
    expect(card).toHaveTextContent('אריה-צפרדע');
    expect(card).toHaveTextContent('71% ניצחונות'); // the demo champion: 17 of 24
  });

  it('the crown shows on the profile picture only for the winner', () => {
    const user = { id: 'u', email: '', name: 'נועה' };
    const { container } = render(<AccountChip user={user} profile={{ emoji: '🦊' }} sounds onToggleSounds={() => {}} />);
    expect(container).not.toHaveTextContent('👑');
    act(() => setCrownForTests(true));
    expect(container).toHaveTextContent('👑');
    act(() => setCrownForTests(false));
  });
});
