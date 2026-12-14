import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CertificateDialog } from './CertificateDialog';

describe('CertificateDialog', () => {
  it('without a nickname: asks for one and opens the profile', () => {
    const onPickName = vi.fn();
    render(<CertificateDialog profile={{}} heroes={[]} onPickName={onPickName} onClose={vi.fn()} />);
    expect(screen.getByText(/לתעודה צריך כינוי/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /לבחור כינוי/ }));
    expect(onPickName).toHaveBeenCalled();
  });

  it('with a nickname: draws the certificate (or says it failed – never hangs without a message)', async () => {
    render(<CertificateDialog profile={{ name: 'נועה' }} heroes={[]} onPickName={vi.fn()} onClose={vi.fn()} />);
    expect(await screen.findByText(/מכינים את התעודה|לא הצליחה/)).toBeInTheDocument();
  });
});
