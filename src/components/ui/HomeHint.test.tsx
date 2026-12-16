import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { HomeHint } from './HomeHint';

describe('HomeHint', () => {
  it('פרופסור ינשופי says the flask leads home; a tap closes it', () => {
    const onClose = vi.fn();
    render(<HomeHint onClose={onClose} />);
    const bubble = screen.getByRole('button', { name: /המבחנה/ });
    expect(bubble).toHaveTextContent('פרופסור ינשופי');
    expect(bubble).toHaveTextContent('הבנתי');
    fireEvent.click(bubble);
    expect(onClose).toHaveBeenCalledOnce();
  });
});
