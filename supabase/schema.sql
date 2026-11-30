-- ===== מעבדת גיבורי-העל – Supabase schema =====
-- Run once in Supabase → SQL Editor → New query → paste → Run. Safe to run again.
--
-- Every Google user gets a profile. Only profiles that the owner APPROVED (Telegram button)
-- can read or write anything. Each user sees only their own heroes, books and coloring pages.

-- ---------- profiles ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  name text,
  avatar_url text,
  approved boolean not null default false,
  notified_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

drop policy if exists "read own profile" on public.profiles;
create policy "read own profile" on public.profiles
  for select to authenticated using (auth.uid() = id);
-- No insert/update/delete policies: only the server (service role) and the trigger below change profiles,
-- so nobody can approve themselves.

-- New Google sign-in → profile row (not approved yet).
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, name, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', new.email),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
-- Only the trigger runs it – not callable through the API.
revoke all on function public.handle_new_user() from public, anon, authenticated;

-- Approved check used by the data policies. Lives in a private schema (not exposed by the API).
create schema if not exists private;
grant usage on schema private to authenticated;
create or replace function private.is_approved()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select approved from public.profiles where id = auth.uid()), false);
$$;
revoke all on function private.is_approved() from public, anon;
grant execute on function private.is_approved() to authenticated;

-- ---------- heroes / stories / coloring pages (JSON documents, one row each) ----------
create table if not exists public.heroes (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  data jsonb not null,
  updated_at timestamptz not null default now()
);
create table if not exists public.stories (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  hero_id text not null,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
create table if not exists public.coloring_pages (
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  hero_id text not null,
  variant int not null,
  url text not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, hero_id)
);

create index if not exists heroes_user_idx on public.heroes (user_id);
create index if not exists stories_user_idx on public.stories (user_id);

alter table public.heroes enable row level security;
alter table public.stories enable row level security;
alter table public.coloring_pages enable row level security;

drop policy if exists "own heroes" on public.heroes;
create policy "own heroes" on public.heroes
  for all to authenticated
  using (auth.uid() = user_id and private.is_approved())
  with check (auth.uid() = user_id and private.is_approved());

drop policy if exists "own stories" on public.stories;
create policy "own stories" on public.stories
  for all to authenticated
  using (auth.uid() = user_id and private.is_approved())
  with check (auth.uid() = user_id and private.is_approved());

drop policy if exists "own coloring" on public.coloring_pages;
create policy "own coloring" on public.coloring_pages
  for all to authenticated
  using (auth.uid() = user_id and private.is_approved())
  with check (auth.uid() = user_id and private.is_approved());

-- Older version of the approved check (after the policies above stopped using it).
drop function if exists public.is_approved();
