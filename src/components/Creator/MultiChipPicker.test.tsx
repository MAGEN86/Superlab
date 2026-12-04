import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { MultiChipPicker } from './MultiChipPicker';

const OPTIONS = ['א', 'ב', 'ג', 'ד', 'ה'].map((l, i) => ({ id: String(i), labelHe: `כוח ${l}`, labelEn: l, emoji: '⭐' }));

function Picker({ initial = [] as string[], known = [] as string[] }) {
  const [selected, setSelected] = useState(initial);
  return (
    <>
      <MultiChipPicker options={OPTIONS} selected={selected} onChange={setSelected} addPlaceholder="משהו" customEmoji="🌟" knownLabels={known} max={3} />
      <output>{selected.join(',')}</output>
    </>
  );
}

describe('MultiChipPicker – at most 3', () => {
  it('a 4th pick waits until one is removed', () => {
    render(<Picker />);
    ['כוח א', 'כוח ב', 'כוח ג'].forEach((name) => fireEvent.click(screen.getByRole('button', { name })));
    expect(screen.getByText(/בחרתם 3/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'כוח ד' })).toBeDisabled();
    expect(screen.getByRole('button', { name: /משהו אחר/ })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'כוח ד' }));
    expect(screen.getByRole('status')).toHaveTextContent('כוח א,כוח ב,כוח ג');

    fireEvent.click(screen.getByRole('button', { name: 'כוח ב' })); // remove one
    fireEvent.click(screen.getByRole('button', { name: 'כוח ד' }));
    expect(screen.getByRole('status')).toHaveTextContent('כוח א,כוח ג,כוח ד');
  });

  it("counts only its own items (wear and gear share one list, 3 each)", () => {
    render(<Picker initial={['חרב', 'מגן', 'כוח א']} known={['חרב', 'מגן']} />);
    expect(screen.getByRole('button', { name: 'כוח ב' })).toBeEnabled();
  });
});
