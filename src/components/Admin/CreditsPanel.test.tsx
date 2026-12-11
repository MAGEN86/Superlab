import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { AdminUser } from '../../services/appConfig';
import { CreditsPanel } from './CreditsPanel';

const changeCredits = vi.fn(async (_user: string, mode: 'add' | 'set', amount: number, _isMe: boolean) => (mode === 'set' ? amount : 7 + amount));
vi.mock('../../services/appConfig', () => ({
  adminApi: { changeCredits: (...args: [string, 'add' | 'set', number, boolean]) => changeCredits(...args) },
}));

const user = { id: 'u1', name: 'נועה', email: 'noa@example.com', credits: 7 } as AdminUser;

describe('CreditsPanel', () => {
  it('quick buttons are +5 / +10 / +20', () => {
    render(<CreditsPanel user={user} isMe={false} onChanged={() => {}} />);
    const quick = screen.getByRole('group', { name: 'הוספה מהירה' });
    expect([...quick.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['+5', '+10', '+20']);
  });

  it('asks in a bubble before adding; "yes" adds, "cancel" does nothing', async () => {
    const onChanged = vi.fn();
    render(<CreditsPanel user={user} isMe={false} onChanged={onChanged} />);
    fireEvent.click(screen.getByRole('button', { name: '+10' }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent('להוסיף 10 קרדיטים ל־נועה?');
    fireEvent.click(screen.getByRole('button', { name: 'ביטול' }));
    expect(changeCredits).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: '+10' }));
    fireEvent.click(screen.getByRole('button', { name: '✅ כן' }));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(changeCredits).toHaveBeenCalledWith('u1', 'add', 10, false);
  });

  it('removing and setting exactly ask too', () => {
    render(<CreditsPanel user={user} isMe={false} onChanged={() => {}} />);
    fireEvent.change(screen.getByLabelText('כמות'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'להוריד את הכמות' }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent('להוריד 3 קרדיטים מ־נועה?');
    fireEvent.click(screen.getByRole('button', { name: 'ביטול' }));
    fireEvent.click(screen.getByRole('button', { name: '🎯 לקבוע בדיוק' }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent('לקבוע ל־נועה בדיוק 3 קרדיטים?');
  });
});
