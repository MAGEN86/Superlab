import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import type { FusionLayout } from '../../types/hero';
import { AnimalGrid, type AnimalSlots } from './AnimalGrid';

function Grid() {
  const [animals, setAnimals] = useState<AnimalSlots>([null, null]);
  const [layout, setLayout] = useState<FusionLayout>('top-bottom');
  return (
    <>
      <AnimalGrid value={animals} onChange={setAnimals} layout={layout} onLayoutChange={setLayout} onSurprise={() => {}} />
      <output>{animals.map((a) => a?.nameHe ?? '-').join(',')}</output>
    </>
  );
}

const tap = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const slots = () => screen.getByRole('status').textContent;

describe('AnimalGrid – which flask a tapped animal goes into', () => {
  it('fills flask 1, then flask 2, then replaces them in turn (the older pick)', () => {
    render(<Grid />);
    tap('אריה');
    expect(slots()).toBe('אריה,-');
    tap('סוס');
    expect(slots()).toBe('אריה,סוס');
    tap('נשר'); // 3rd tap → flask 1
    expect(slots()).toBe('נשר,סוס');
    tap('תוכי'); // 4th → flask 2
    expect(slots()).toBe('נשר,תוכי');
    tap('כריש'); // 5th → flask 1 again
    expect(slots()).toBe('כריש,תוכי');
  });

  it('an emptied flask is refilled first, then the older pick is replaced', () => {
    render(<Grid />);
    tap('אריה');
    tap('סוס');
    tap('אריה'); // tapping a chosen animal removes it
    expect(slots()).toBe('-,סוס');
    tap('נשר'); // fills the empty flask 1
    expect(slots()).toBe('נשר,סוס');
    tap('תוכי'); // סוס is now the older pick → flask 2
    expect(slots()).toBe('נשר,תוכי');
  });
});

describe('AnimalGrid – head / body', () => {
  it('shows which flask is the head and which the body before any animal is chosen, and ⇄ swaps them', () => {
    render(<Grid />);
    expect(screen.getByRole('button', { name: 'חיה 1 – עוד לא נבחרה (ראש)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'חיה 2 – עוד לא נבחרה (גוף)' })).toBeInTheDocument();
    tap('להחליף בין הראש לגוף');
    expect(screen.getByRole('button', { name: 'חיה 1 – עוד לא נבחרה (גוף)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'חיה 2 – עוד לא נבחרה (ראש)' })).toBeInTheDocument();
  });
});
