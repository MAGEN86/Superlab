import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { kikiDraft } from '../../test/fixtures';
import type { Hero } from '../../types/hero';
import { Gallery } from './Gallery';

const hero = (id: string, name: string): Hero => ({
  ...kikiDraft({ name }),
  id,
  description: '',
  stats: { strength: 3, speed: 3, wisdom: 3, humor: 3 },
  imageUrl: 'data:image/png;base64,',
  characterBible: { visualSummary: '', costumeAndGear: '', artStyle: '', colorPalette: [], personality: '', negativePrompt: '' },
  variant: 0,
  isMock: true,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
});

const renderGallery = (onDelete = vi.fn()) => {
  render(<Gallery heroes={[hero('a', 'קיקי'), hero('b', 'בומבה')]} onOpen={() => {}} onAdventure={() => {}} onDelete={onDelete} onCreate={() => {}} />);
  return onDelete;
};

describe('Gallery delete asks first in a speech bubble', () => {
  it('the trash button opens a bubble; "yes" deletes that hero only', () => {
    const onDelete = renderGallery();
    fireEvent.click(screen.getByRole('button', { name: 'מחק את קיקי' }));
    expect(onDelete).not.toHaveBeenCalled();
    const bubble = screen.getByRole('alertdialog');
    expect(bubble).toHaveTextContent('למחוק את קיקי?');
    fireEvent.click(screen.getByRole('button', { name: 'כן, למחוק' }));
    expect(onDelete).toHaveBeenCalledOnce();
    expect(onDelete.mock.calls[0][0].id).toBe('a');
  });

  it('cancel, Escape or a tap outside close the bubble without deleting', async () => {
    const onDelete = renderGallery();
    fireEvent.click(screen.getByRole('button', { name: 'מחק את קיקי' }));
    fireEvent.click(screen.getByRole('button', { name: '✋ ביטול' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());

    fireEvent.click(screen.getByRole('button', { name: 'מחק את בומבה' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());

    fireEvent.click(screen.getByRole('button', { name: 'מחק את בומבה' }));
    fireEvent.pointerDown(document.body);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(onDelete).not.toHaveBeenCalled();
  });
});
