import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/* The lab itself, the account and the server are stand-ins: only the order of opening is tested here. */
vi.mock('../App', () => ({ default: () => <p>🧪 the lab</p> }));
vi.mock('../services/billing', () => ({ restorePurchases: vi.fn(() => Promise.resolve()) }));
vi.mock('../services/auth', async (original) => ({
  ...(await original<typeof import('../services/auth')>()),
  watchAccess: (onChange: (state: import('../services/auth').AccessState) => void) => {
    onChange({ status: 'approved', user: { id: 'u1', email: 'kid@example.com', name: 'Kid' } });
    return () => {};
  },
}));
const cloud = vi.hoisted(() => ({ local: true, resolveCloud: (_ok: boolean) => {} }));
vi.mock('../services/cloud', () => ({
  closeUserData: vi.fn(),
  watchCloud: vi.fn(() => () => {}),
  openUserData: vi.fn(async () => ({ local: cloud.local, cloud: new Promise<boolean>((resolve) => (cloud.resolveCloud = resolve)) })),
}));
const config = vi.hoisted(() => ({ cached: true }));
vi.mock('../services/appConfig', async (original) => ({
  ...(await original<typeof import('../services/appConfig')>()),
  applyCachedConfig: vi.fn(() => config.cached),
  loadAppConfig: vi.fn(() => new Promise<void>(() => {})), // the server never answers in these tests
}));

const { AuthGate } = await import('./AuthGate');

describe('AuthGate – how fast the lab opens', () => {
  beforeEach(() => {
    cloud.local = true;
    config.cached = true;
  });

  it('opens at once with the device copy and the last config – the cloud and the server answer later', async () => {
    render(<AuthGate />);
    expect(await screen.findByText('🧪 the lab')).toBeInTheDocument();
  });

  it('a device that has never had this account waits for the cloud copy first', async () => {
    cloud.local = false;
    render(<AuthGate />);
    expect(await screen.findByText('מביאים את הגיבורים שלכם...')).toBeInTheDocument();
    expect(screen.queryByText('🧪 the lab')).toBeNull();
    await act(async () => cloud.resolveCloud(true));
    expect(await screen.findByText('🧪 the lab')).toBeInTheDocument();
  });
});
