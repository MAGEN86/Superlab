import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const signInWithEmail = vi.fn();
vi.mock('../services/auth', async (original) => ({
  ...(await original<typeof import('../services/auth')>()),
  signInWithEmail: (email: string, password: string) => signInWithEmail(email, password),
}));

const { ReviewerSignIn } = await import('./AuthGate');

describe('ReviewerSignIn (app-store reviewers)', () => {
  it('is folded; opens to email + password and signs in with them', async () => {
    signInWithEmail.mockResolvedValue('');
    render(<ReviewerSignIn />);
    expect(screen.queryByPlaceholderText('Password')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /כניסה לבודקים/ }));
    fireEvent.change(screen.getByPlaceholderText('Email'), { target: { value: 'review@test.com' } });
    fireEvent.change(screen.getByPlaceholderText('Password'), { target: { value: 'pw-123456' } });
    fireEvent.click(screen.getByRole('button', { name: /Sign in/ }));
    expect(signInWithEmail).toHaveBeenCalledWith('review@test.com', 'pw-123456');
  });

  it('shows a wrong-password message', async () => {
    signInWithEmail.mockResolvedValue('המייל או הסיסמה לא נכונים.');
    render(<ReviewerSignIn />);
    fireEvent.click(screen.getByRole('button', { name: /כניסה לבודקים/ }));
    fireEvent.change(screen.getByPlaceholderText('Email'), { target: { value: 'a@b.c' } });
    fireEvent.change(screen.getByPlaceholderText('Password'), { target: { value: 'x' } });
    fireEvent.click(screen.getByRole('button', { name: /Sign in/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('לא נכונים');
  });
});
