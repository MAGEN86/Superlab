import { fireEvent, render } from '@testing-library/react';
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

/*
 * Plain DOM lookups on purpose: getByRole(…, { name }) works out the accessible name of every one of the ~60 animal
 * buttons on each call – ~1.5 s for one test alone, and past the 5 s test limit when the whole suite runs in parallel.
 */
const buttons = () => [...document.querySelectorAll('button')];
/** A button by its aria-label, or an animal tile by the animal's name. */
const button = (name: string) => {
  const found = buttons().find((b) => b.getAttribute('aria-label') === name || b.querySelector('span:nth-of-type(2)')?.textContent === name);
  if (!found) throw new Error(`no button "${name}"`);
  return found;
};
const tap = (name: string) => fireEvent.click(button(name));
const slots = () => document.querySelector('output')?.textContent;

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
    expect(button('חיה 1 – עוד לא נבחרה (ראש)')).toBeInTheDocument();
    expect(button('חיה 2 – עוד לא נבחרה (גוף)')).toBeInTheDocument();
    tap('להחליף בין הראש לגוף');
    expect(button('חיה 1 – עוד לא נבחרה (גוף)')).toBeInTheDocument();
    expect(button('חיה 2 – עוד לא נבחרה (ראש)')).toBeInTheDocument();
  });
});
