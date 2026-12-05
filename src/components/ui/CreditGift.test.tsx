import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { closeGiftNotice, giftTitle, loadAppConfig } from '../../services/appConfig';
import { CreditGiftNotice } from './CreditGift';

const serverSays = (body: unknown) =>
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>().mockImplementation(async (input) => Response.json(String(input).includes('credit-gift-seen') ? { gift: 0 } : body)),
  );

afterEach(() => {
  closeGiftNotice();
  vi.unstubAllGlobals();
});

describe('"🎉 קיבלתם N קרדיטים!" notice', () => {
  it('Hebrew title for one credit and for many', () => {
    expect(giftTitle(1)).toBe('קיבלתם קרדיט אחד!');
    expect(giftTitle(14)).toBe('קיבלתם 14 קרדיטים!');
  });

  it('shows the gift and the new balance, and closes for good with the big button', async () => {
    serverSays({ config: {}, credits: 19, gift: 14 });
    await loadAppConfig();
    render(<CreditGiftNotice />);
    expect(screen.getByRole('alertdialog')).toHaveTextContent('קיבלתם 14 קרדיטים!');
    expect(screen.getByRole('alertdialog')).toHaveTextContent('🪙 19');
    fireEvent.click(screen.getByRole('button', { name: /בואו נמציא/ }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
  });

  it('nothing on screen without a gift', async () => {
    serverSays({ config: {}, credits: 5, gift: 0 });
    await loadAppConfig();
    render(<CreditGiftNotice />);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });
});
