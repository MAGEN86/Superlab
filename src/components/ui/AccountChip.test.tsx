import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LabUser } from '../../services/auth';
import { closeGate, openGate } from '../../services/parentGate';

const deleteMyAccount = vi.fn();
vi.mock('../../services/cloud', () => ({ deleteMyAccount: () => deleteMyAccount() }));

const { AccountChip } = await import('./AccountChip');

const user: LabUser = { id: 'u1', name: 'נועה', email: 'noa@example.com' };
const chip = (canDelete = true) =>
  render(<AccountChip user={user} onSignOut={() => {}} sounds onToggleSounds={() => {}} canDelete={canDelete} />);
const openMenu = () => fireEvent.click(screen.getByRole('button', { name: /תפריט/ }));

beforeEach(() => {
  deleteMyAccount.mockReset();
  openGate(); // a grown-up already answered the parent gate
});

describe('account menu – parent gate', () => {
  it('asks a grown-up question before deleting', () => {
    closeGate();
    chip();
    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: /מחיקת החשבון/ }));
    expect(screen.getByText('רגע – זה בשביל ההורים')).toBeInTheDocument();
    expect(screen.queryByText('למחוק את החשבון?')).not.toBeInTheDocument();
  });

  it('the question covers the whole screen (drawn in <body>) and tapping it keeps the menu open', () => {
    closeGate();
    const { container } = chip();
    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: /מחיקת החשבון/ }));
    const dialog = screen.getByRole('dialog');
    expect(container.contains(dialog)).toBe(false); // not inside the header's box
    fireEvent.pointerDown(screen.getByRole('button', { name: '7' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /מחיקת החשבון/ })).toBeInTheDocument();
  });
});

describe('account menu – sound and the admin page', () => {
  it('are there on every screen size (the header has no buttons for them)', () => {
    const onAdmin = vi.fn();
    render(<AccountChip user={user} sounds onToggleSounds={() => {}} onAdmin={onAdmin} />);
    openMenu();
    const admin = screen.getByRole('menuitem', { name: /ניהול/ });
    [admin, screen.getByRole('menuitemcheckbox')].forEach((row) => expect(row.className).not.toMatch(/hidden/));
    fireEvent.click(admin);
    expect(onAdmin).toHaveBeenCalledTimes(1);
  });

  it('only the owner gets the admin page', () => {
    chip();
    openMenu();
    expect(screen.queryByRole('menuitem', { name: /ניהול/ })).not.toBeInTheDocument();
  });
});

describe('account menu – privacy policy and account deletion', () => {
  it('the menu holds the privacy policy link', () => {
    chip();
    openMenu();
    expect(screen.getByRole('menuitem', { name: /מדיניות פרטיות/ })).toHaveAttribute('href', '/privacy.html');
  });

  it('asks twice before deleting – and cancel deletes nothing', async () => {
    deleteMyAccount.mockResolvedValue(true);
    chip();
    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: /מחיקת החשבון/ }));
    expect(screen.getByText('למחוק את החשבון?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /ביטול/ }));
    expect(deleteMyAccount).not.toHaveBeenCalled();

    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: /מחיקת החשבון/ }));
    fireEvent.click(screen.getByRole('button', { name: /המשך/ }));
    expect(deleteMyAccount).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole('button', { name: /כן, למחוק הכול/ }));
    await waitFor(() => expect(deleteMyAccount).toHaveBeenCalledTimes(1));
  });

  it('tells when the deletion failed, and can try again', async () => {
    deleteMyAccount.mockResolvedValue(false);
    chip();
    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: /מחיקת החשבון/ }));
    fireEvent.click(screen.getByRole('button', { name: /המשך/ }));
    fireEvent.click(await screen.findByRole('button', { name: /כן, למחוק הכול/ }));
    expect(await screen.findByText('לא הצלחנו למחוק')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /לנסות שוב/ }));
    await waitFor(() => expect(deleteMyAccount).toHaveBeenCalledTimes(2));
  });

  it('the owner account has no delete option', () => {
    chip(false);
    openMenu();
    expect(screen.queryByRole('menuitem', { name: /מחיקת החשבון/ })).not.toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /מדיניות פרטיות/ })).toBeInTheDocument();
  });
});
