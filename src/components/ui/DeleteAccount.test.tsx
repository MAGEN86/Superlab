import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const deleteMyAccount = vi.fn();
vi.mock('../../services/cloud', () => ({ deleteMyAccount: () => deleteMyAccount() }));

const { DeleteAccountLink } = await import('./DeleteAccount');

beforeEach(() => deleteMyAccount.mockReset());

describe('DeleteAccountLink', () => {
  it('asks twice before deleting – and cancel deletes nothing', async () => {
    deleteMyAccount.mockResolvedValue(true);
    render(<DeleteAccountLink />);
    fireEvent.click(screen.getByRole('button', { name: /מחיקת החשבון/ }));
    expect(screen.getByText('למחוק את החשבון?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /ביטול/ }));
    expect(deleteMyAccount).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /מחיקת החשבון/ }));
    fireEvent.click(screen.getByRole('button', { name: /המשך/ }));
    expect(deleteMyAccount).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole('button', { name: /כן, למחוק הכול/ }));
    await waitFor(() => expect(deleteMyAccount).toHaveBeenCalledTimes(1));
  });

  it('tells when the deletion failed', async () => {
    deleteMyAccount.mockResolvedValue(false);
    render(<DeleteAccountLink />);
    fireEvent.click(screen.getByRole('button', { name: /מחיקת החשבון/ }));
    fireEvent.click(screen.getByRole('button', { name: /המשך/ }));
    fireEvent.click(await screen.findByRole('button', { name: /כן, למחוק הכול/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('לא הצלחנו למחוק');
  });
});
