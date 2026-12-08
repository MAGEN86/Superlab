import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useParentGate } from '../../hooks/useParentGate';
import { closeGate } from '../../services/parentGate';

function Grown({ action }: { action: () => void }) {
  const { ask, gate } = useParentGate();
  return (
    <>
      <button type="button" onClick={() => ask(action)}>
        grown-up
      </button>
      {gate}
    </>
  );
}

/** Reads "a × b = ?" from the dialog and returns the right answer. */
function answer(): number {
  const text = screen.getByText(/× \d = \?/).textContent ?? '';
  const [a, b] = text.match(/\d/g)!.map(Number);
  return a * b;
}

function typeNumber(n: number) {
  for (const digit of String(n)) fireEvent.click(screen.getByRole('button', { name: digit }));
  fireEvent.click(screen.getByRole('button', { name: 'אישור' }));
}

describe('ParentGate', () => {
  afterEach(() => closeGate());

  it('runs the action only after the right answer, then stays open', () => {
    const action = vi.fn();
    render(<Grown action={action} />);
    fireEvent.click(screen.getByText('grown-up'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    typeNumber(answer() + 1);
    expect(action).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('לא נכון');

    typeNumber(answer());
    expect(action).toHaveBeenCalledTimes(1);

    // A grown-up just answered – no second question for a few minutes.
    fireEvent.click(screen.getByText('grown-up'));
    expect(action).toHaveBeenCalledTimes(2);
  });

  it('cancel closes the question without running the action', () => {
    const action = vi.fn();
    render(<Grown action={action} />);
    fireEvent.click(screen.getByText('grown-up'));
    fireEvent.click(screen.getByRole('button', { name: /ביטול/ }));
    expect(action).not.toHaveBeenCalled();
  });
});
