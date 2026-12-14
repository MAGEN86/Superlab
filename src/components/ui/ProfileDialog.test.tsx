import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ProfileDialog } from './ProfileDialog';

describe('ProfileDialog', () => {
  it('saves the nickname, picture, addressing and age the child picked', () => {
    const onSave = vi.fn();
    const onClose = vi.fn();
    render(<ProfileDialog profile={{}} onSave={onSave} onClose={onClose} />);
    fireEvent.change(screen.getByLabelText(/איך יקראו לך/), { target: { value: '  נועה  ' } });
    fireEvent.click(screen.getByRole('button', { name: '🦄' }));
    fireEvent.click(screen.getByRole('button', { name: /בת/ }));
    fireEvent.click(screen.getByRole('button', { name: '7-9' }));
    fireEvent.click(screen.getByRole('button', { name: /לשמור/ }));
    expect(onSave).toHaveBeenCalledWith({ name: 'נועה', emoji: '🦄', gender: 'girl', age: '7-9' });
    expect(onClose).toHaveBeenCalled();
  });

  it('a rude nickname cannot be saved', () => {
    const onSave = vi.fn();
    render(<ProfileDialog profile={{}} onSave={onSave} onClose={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/איך יקראו לך/), { target: { value: 'shit' } });
    expect(screen.getByText(/אי אפשר את השם הזה/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /לשמור/ })).toBeDisabled();
  });

  it('🎲 fills in a nickname', () => {
    render(<ProfileDialog profile={{}} onSave={vi.fn()} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'הציעו לי כינוי' }));
    expect((screen.getByLabelText(/איך יקראו לך/) as HTMLInputElement).value).not.toBe('');
  });
});
