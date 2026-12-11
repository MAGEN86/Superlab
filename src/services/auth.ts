import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import { t } from '../i18n';
import { savedSource } from './source';
import { loadSettings, saveSettings } from './storage';

/**
 * Google sign-in + approval (Supabase). The ONLY module that talks to Supabase Auth / the lab server's
 * access endpoints. When VITE_SUPABASE_URL is not set (local development) accounts are switched off and the
 * app works exactly as before (no sign-in screen).
 */

export interface LabUser {
  id: string;
  email: string;
  name: string;
  avatarUrl?: string;
}

export type AccessState =
  | { status: 'off' } // accounts not configured (local development)
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'pending'; user: LabUser } // signed in, waiting for the owner's approval
  | { status: 'approved'; user: LabUser };

/** The lab server (api/lab.ts). */
export const LAB_API = '/api/lab';

let client: SupabaseClient | null = null;
let accessToken = '';

export function accountsEnabled(): boolean {
  return Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY);
}

export function supabase(): SupabaseClient | null {
  if (!accountsEnabled()) return null;
  client ??= createClient(import.meta.env.VITE_SUPABASE_URL!, import.meta.env.VITE_SUPABASE_ANON_KEY!, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  return client;
}

/** Current session token for the lab server ('' when signed out). */
export function currentAccessToken(): string {
  return accessToken;
}

const toUser = (session: Session): LabUser => {
  const meta = session.user.user_metadata as { full_name?: string; name?: string; avatar_url?: string; picture?: string };
  return {
    id: session.user.id,
    email: session.user.email ?? '',
    name: meta.full_name || meta.name || session.user.email || '',
    avatarUrl: meta.avatar_url || meta.picture,
  };
};

export async function signInWithGoogle(): Promise<void> {
  const sb = supabase();
  if (!sb) return;
  await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } });
}

/**
 * Email + password sign-in – only for accounts the owner created in Supabase (the Google Play reviewers' test
 * account). Such accounts wait for the owner's approval. Returns an error message in Hebrew, or '' on success.
 */
export async function signInWithEmail(email: string, password: string): Promise<string> {
  const sb = supabase();
  if (!sb) return t('signin.unavailable');
  const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
  return error ? t('signin.wrong') : '';
}

export async function signOut(): Promise<void> {
  accessToken = '';
  await supabase()?.auth.signOut();
}

/** Asks the server: approved? If not, it alerts the owner (once) on Telegram. */
async function requestAccess(token: string): Promise<boolean> {
  try {
    const source = savedSource(); // 📣 where this new user came from (counted once, on the server)
    const res = await fetch(`${LAB_API}?action=request-access`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(source ? { source } : {}),
    });
    if (!res.ok) return false;
    return Boolean(((await res.json()) as { approved?: boolean }).approved);
  } catch {
    return false;
  }
}

/** Approval as stored in the database (readable only by the user themself). */
async function profileApproved(sb: SupabaseClient, userId: string): Promise<boolean> {
  const { data } = await sb.from('profiles').select('approved').eq('id', userId).maybeSingle();
  return Boolean((data as { approved?: boolean } | null)?.approved);
}

async function resolve(session: Session | null): Promise<AccessState> {
  const sb = supabase();
  if (!sb) return { status: 'off' };
  if (!session) {
    accessToken = '';
    return { status: 'signed-out' };
  }
  accessToken = session.access_token;
  const user = toUser(session);
  const approved = (await profileApproved(sb, user.id)) || (await requestAccess(session.access_token));
  return approved ? { status: 'approved', user } : { status: 'pending', user };
}

/** Keeps "this account is approved" on the device (settings `approvedUser`) – or forgets it. */
function rememberApproval(state: AccessState, userId: string | null): void {
  const saved = loadSettings().approvedUser;
  if (state.status === 'approved' && saved !== state.user.id) saveSettings({ approvedUser: state.user.id });
  else if (state.status !== 'approved' && saved && saved === userId) saveSettings({ approvedUser: undefined });
}

/** Subscribes to sign-in changes; calls back with the access state. Returns unsubscribe. */
export function watchAccess(onChange: (state: AccessState) => void): () => void {
  const sb = supabase();
  if (!sb) {
    onChange({ status: 'off' });
    return () => {};
  }
  let alive = true;
  let lastUserId: string | null | undefined;
  const emit = (session: Session | null) => {
    accessToken = session?.access_token ?? '';
    const userId = session?.user.id ?? null;
    if (userId === lastUserId) return; // token refresh only – nothing to re-check
    lastUserId = userId;
    // Approved last time on this device: in at once (one database round trip less before the lab opens); the
    // check below still runs and sends a blocked user to the waiting screen. The server checks every AI call anyway.
    if (session && loadSettings().approvedUser === session.user.id) onChange({ status: 'approved', user: toUser(session) });
    void resolve(session).then((state) => {
      if (!alive) return;
      rememberApproval(state, userId);
      onChange(state);
    });
  };
  void sb.auth.getSession().then(({ data }) => emit(data.session));
  const { data } = sb.auth.onAuthStateChange((_event, session) => emit(session));
  return () => {
    alive = false;
    data.subscription.unsubscribe();
  };
}

/** "Check again" on the waiting screen. */
export async function recheckAccess(): Promise<AccessState> {
  const sb = supabase();
  if (!sb) return { status: 'off' };
  const { data } = await sb.auth.getSession();
  return resolve(data.session);
}
