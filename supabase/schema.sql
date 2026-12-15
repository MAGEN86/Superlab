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

-- ===================== Admin page (owner only, through the server) =====================

-- App settings + content (one JSON row). Server only (service role) – no policies on purpose.
create table if not exists public.app_config (
  id text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.app_config enable row level security;

-- Activity log. Server only (service role) – users can't read or write it.
create table if not exists public.activity (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users (id) on delete cascade,
  kind text not null,
  detail text,
  created_at timestamptz not null default now()
);
create index if not exists activity_created_idx on public.activity (created_at desc);
create index if not exists activity_user_idx on public.activity (user_id, created_at desc);
alter table public.activity enable row level security;

-- New creations are logged automatically.
create or replace function private.log_creation()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'heroes' then
    insert into public.activity (user_id, kind, detail) values (new.user_id, 'hero', left(new.data ->> 'name', 120));
  elsif tg_table_name = 'stories' then
    insert into public.activity (user_id, kind, detail) values (new.user_id, 'story', left(new.data ->> 'title', 120));
  else
    insert into public.activity (user_id, kind, detail)
    values (new.user_id, 'coloring', left((select h.data ->> 'name' from public.heroes h where h.id = new.hero_id), 120));
  end if;
  return new;
end;
$$;
revoke all on function private.log_creation() from public, anon, authenticated;

drop trigger if exists log_hero on public.heroes;
create trigger log_hero after insert on public.heroes for each row execute function private.log_creation();
drop trigger if exists log_story on public.stories;
create trigger log_story after insert on public.stories for each row execute function private.log_creation();
drop trigger if exists log_coloring on public.coloring_pages;
create trigger log_coloring after insert on public.coloring_pages for each row execute function private.log_creation();

-- Admin statistics (called only by the server with the service role).
create or replace function public.admin_user_stats()
returns table (
  id uuid, email text, name text, avatar_url text, approved boolean, created_at timestamptz,
  last_sign_in_at timestamptz, last_active timestamptz,
  heroes bigint, stories bigint, coloring bigint, images_today bigint, ai_week bigint
) language sql stable security definer set search_path = public as $$
  select p.id, p.email, p.name, p.avatar_url, p.approved, p.created_at,
    u.last_sign_in_at,
    (select max(a.created_at) from public.activity a where a.user_id = p.id),
    (select count(*) from public.heroes h where h.user_id = p.id),
    (select count(*) from public.stories s where s.user_id = p.id),
    (select count(*) from public.coloring_pages c where c.user_id = p.id),
    (select count(*) from public.activity a where a.user_id = p.id and a.kind = 'ai-image' and a.created_at > date_trunc('day', now())),
    (select count(*) from public.activity a where a.user_id = p.id and a.kind like 'ai-%' and a.created_at > now() - interval '7 days')
  from public.profiles p left join auth.users u on u.id = p.id
  order by p.created_at desc;
$$;

create or replace function public.admin_overview()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'users', (select count(*) from public.profiles),
    'approved', (select count(*) from public.profiles where approved),
    'active_week', (select count(distinct user_id) from public.activity where created_at > now() - interval '7 days'),
    'active_today', (select count(distinct user_id) from public.activity where created_at > date_trunc('day', now())),
    'heroes', (select count(*) from public.heroes),
    'stories', (select count(*) from public.stories),
    'coloring', (select count(*) from public.coloring_pages),
    'images_today', (select count(*) from public.activity where kind = 'ai-image' and created_at > date_trunc('day', now())),
    'ai_today', (select count(*) from public.activity where kind like 'ai-%' and created_at > date_trunc('day', now())),
    'days', (
      select coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'images', d.images, 'creations', d.creations, 'users', d.users) order by d.day), '[]'::jsonb)
      from (
        select g.day::date as day,
          (select count(*) from public.activity a where a.kind = 'ai-image' and a.created_at >= g.day and a.created_at < g.day + interval '1 day') as images,
          (select count(*) from public.activity a where a.kind in ('hero', 'story', 'coloring') and a.created_at >= g.day and a.created_at < g.day + interval '1 day') as creations,
          (select count(distinct a.user_id) from public.activity a where a.created_at >= g.day and a.created_at < g.day + interval '1 day') as users
        from generate_series(date_trunc('day', now()) - interval '13 days', date_trunc('day', now()), interval '1 day') as g(day)
      ) d
    )
  );
$$;

-- Images a user made today (the server's per-user daily cap).
create or replace function public.images_today(uid uuid)
returns bigint language sql stable security definer set search_path = public as $$
  select count(*) from public.activity where user_id = uid and kind = 'ai-image' and created_at > date_trunc('day', now());
$$;

revoke all on function public.admin_user_stats() from public, anon, authenticated;
revoke all on function public.admin_overview() from public, anon, authenticated;
revoke all on function public.images_today(uuid) from public, anon, authenticated;
grant execute on function public.admin_user_stats() to service_role;
grant execute on function public.admin_overview() to service_role;
grant execute on function public.images_today(uuid) to service_role;

-- ===================== Credits (every AI picture costs credits; charged by the server) =====================

alter table public.profiles add column if not exists credits integer not null default 0;
alter table public.profiles add column if not exists welcome_given boolean not null default false;

-- Take credits only if there are enough (atomic). Returns the new balance, or -1 = not enough.
create or replace function public.spend_credits(uid uuid, amount integer)
returns integer language plpgsql security definer set search_path = public as $$
declare left_over integer;
begin
  update public.profiles set credits = credits - amount where id = uid and credits >= amount returning credits into left_over;
  return coalesce(left_over, -1);
end;
$$;

-- Add (or remove, with a negative amount) credits; never below 0. Returns the new balance (-1 = no such user).
create or replace function public.add_credits(uid uuid, amount integer)
returns integer language plpgsql security definer set search_path = public as $$
declare balance integer;
begin
  update public.profiles set credits = greatest(0, credits + amount) where id = uid returning credits into balance;
  return coalesce(balance, -1);
end;
$$;

-- Set an exact balance (admin page). Returns the new balance (-1 = no such user).
create or replace function public.set_credits(uid uuid, amount integer)
returns integer language plpgsql security definer set search_path = public as $$
declare balance integer;
begin
  update public.profiles set credits = greatest(0, amount) where id = uid returning credits into balance;
  return coalesce(balance, -1);
end;
$$;

-- The welcome gift, once per user. Returns the new balance, or -1 = already given / no such user.
create or replace function public.grant_welcome(uid uuid, amount integer)
returns integer language plpgsql security definer set search_path = public as $$
declare balance integer;
begin
  update public.profiles set credits = credits + greatest(0, amount), welcome_given = true
  where id = uid and not welcome_given returning credits into balance;
  return coalesce(balance, -1);
end;
$$;

revoke all on function public.spend_credits(uuid, integer) from public, anon, authenticated;
revoke all on function public.add_credits(uuid, integer) from public, anon, authenticated;
revoke all on function public.set_credits(uuid, integer) from public, anon, authenticated;
revoke all on function public.grant_welcome(uuid, integer) from public, anon, authenticated;
grant execute on function public.spend_credits(uuid, integer) to service_role;
grant execute on function public.add_credits(uuid, integer) to service_role;
grant execute on function public.set_credits(uuid, integer) to service_role;
grant execute on function public.grant_welcome(uuid, integer) to service_role;

-- Admin user list with the balance (replaces the version above).
drop function if exists public.admin_user_stats();
create function public.admin_user_stats()
returns table (
  id uuid, email text, name text, avatar_url text, approved boolean, created_at timestamptz,
  last_sign_in_at timestamptz, last_active timestamptz,
  heroes bigint, stories bigint, coloring bigint, images_today bigint, ai_week bigint, credits integer
) language sql stable security definer set search_path = public as $$
  select p.id, p.email, p.name, p.avatar_url, p.approved, p.created_at,
    u.last_sign_in_at,
    (select max(a.created_at) from public.activity a where a.user_id = p.id),
    (select count(*) from public.heroes h where h.user_id = p.id),
    (select count(*) from public.stories s where s.user_id = p.id),
    (select count(*) from public.coloring_pages c where c.user_id = p.id),
    (select count(*) from public.activity a where a.user_id = p.id and a.kind = 'ai-image' and a.created_at > date_trunc('day', now())),
    (select count(*) from public.activity a where a.user_id = p.id and a.kind like 'ai-%' and a.created_at > now() - interval '7 days'),
    p.credits
  from public.profiles p left join auth.users u on u.id = p.id
  order by p.created_at desc;
$$;
revoke all on function public.admin_user_stats() from public, anon, authenticated;
grant execute on function public.admin_user_stats() to service_role;

-- When the user last asked the owner for more credits (Telegram "add credits" buttons work once per request).
alter table public.profiles add column if not exists credit_request_at timestamptz;

-- Set by the owner (admin page / Telegram "block" button). New users get in automatically; blocked users never do.
alter table public.profiles add column if not exists blocked boolean not null default false;

-- ---------- Account deletion (in the app: account menu → "מחיקת החשבון") ----------
-- Deleting the auth user removes the profile, heroes, stories, coloring pages and activity (on delete cascade).
-- Kept: only a one-way fingerprint of the email (sha256 of the lowercase address – no name, no email) so that
-- signing up again does not give the welcome credits again and does not lift a block.
create table if not exists private.deleted_accounts (
  email_hash text primary key,
  blocked boolean not null default false,
  deleted_at timestamptz not null default now()
);
revoke all on private.deleted_accounts from public, anon, authenticated;

create or replace function private.email_hash(email text)
returns text language sql immutable as $$
  select encode(sha256(convert_to(lower(trim(coalesce(email, ''))), 'UTF8')), 'hex')
$$;

-- Called by the server (service role) for the signed-in user only. true = deleted.
create or replace function public.delete_account(uid uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  p public.profiles%rowtype;
begin
  select * into p from public.profiles where id = uid;
  if not found then return false; end if;
  if coalesce(p.email, '') <> '' then
    insert into private.deleted_accounts (email_hash, blocked)
    values (private.email_hash(p.email), p.blocked)
    on conflict (email_hash) do update
      set blocked = private.deleted_accounts.blocked or excluded.blocked, deleted_at = now();
  end if;
  delete from auth.users where id = uid;
  return true;
end;
$$;
revoke all on function public.delete_account(uuid) from public, anon, authenticated;
grant execute on function public.delete_account(uuid) to service_role;

-- New Google sign-in → profile row; a returning (deleted) email gets no second welcome gift and stays blocked.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  gone private.deleted_accounts%rowtype;
begin
  select * into gone from private.deleted_accounts where email_hash = private.email_hash(new.email);
  insert into public.profiles (id, email, name, avatar_url, welcome_given, blocked)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', new.email),
    new.raw_user_meta_data ->> 'avatar_url',
    gone.email_hash is not null,
    coalesce(gone.blocked, false)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke all on function public.handle_new_user() from public, anon, authenticated;

-- ---------- "🎉 קיבלתם N קרדיטים!" – owner gifts the user has not seen yet ----------
-- The server notes every owner grant (admin page add / set up, Telegram +5 / +14 / +30) here; the app shows the
-- notice once and then subtracts what it showed (a grant that arrives in between stays for the next notice).
-- The welcome gift and refunds of failed pictures are never noted. Safe to run again.
alter table public.profiles add column if not exists credit_gift integer not null default 0;
alter table public.profiles add column if not exists credit_gift_at timestamptz;

-- Add to the unseen gift. Returns the unseen total (-1 = no such user).
create or replace function public.note_credit_gift(uid uuid, amount integer)
returns integer language plpgsql security definer set search_path = public as $$
declare total integer;
begin
  update public.profiles set credit_gift = credit_gift + greatest(0, amount), credit_gift_at = now()
  where id = uid returning credit_gift into total;
  return coalesce(total, -1);
end;
$$;

-- The notice was shown: take that much off (never below 0). Returns what is still unseen (-1 = no such user).
create or replace function public.seen_credit_gift(uid uuid, amount integer)
returns integer language plpgsql security definer set search_path = public as $$
declare total integer;
begin
  update public.profiles set credit_gift = greatest(0, credit_gift - greatest(0, amount))
  where id = uid returning credit_gift into total;
  return coalesce(total, -1);
end;
$$;

revoke all on function public.note_credit_gift(uuid, integer) from public, anon, authenticated;
revoke all on function public.seen_credit_gift(uuid, integer) from public, anon, authenticated;
grant execute on function public.note_credit_gift(uuid, integer) to service_role;
grant execute on function public.seen_credit_gift(uuid, integer) to service_role;

-- ===================== 🛒 Credit purchases (Google Play Billing, the Play app only) =====================
-- One row per Google Play purchase token. The server verifies the purchase with Google first, then
-- record_purchase adds the credits – once: the same token never pays twice (unique). Kept when an account is
-- deleted (user_id → null, no email here) as a sales record. Server only (service role). Safe to run again.
create table if not exists public.purchases (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users (id) on delete set null,
  purchase_token text not null unique,
  order_id text,
  product_id text not null,
  credits integer not null,
  test boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists purchases_created_idx on public.purchases (created_at desc);
create index if not exists purchases_user_idx on public.purchases (user_id, created_at desc);
alter table public.purchases enable row level security;

-- Record a verified purchase and add its credits (atomic). Returns the new balance,
-- -2 = this purchase token was already recorded (nothing added), -1 = no such user.
create or replace function public.record_purchase(uid uuid, token text, order_ref text, product text, amount integer, is_test boolean)
returns integer language plpgsql security definer set search_path = public as $$
declare balance integer;
begin
  if not exists (select 1 from public.profiles where id = uid) then
    return -1;
  end if;
  insert into public.purchases (user_id, purchase_token, order_id, product_id, credits, test)
  values (uid, token, order_ref, product, greatest(0, amount), is_test)
  on conflict (purchase_token) do nothing;
  if not found then
    return -2;
  end if;
  update public.profiles set credits = credits + greatest(0, amount) where id = uid returning credits into balance;
  return coalesce(balance, -1);
end;
$$;

revoke all on function public.record_purchase(uuid, text, text, text, integer, boolean) from public, anon, authenticated;
grant execute on function public.record_purchase(uuid, text, text, text, integer, boolean) to service_role;

-- ===================== 🖼️ Kept pictures (a picture is paid for once, even if the app closed meanwhile) =====================
-- The app sends every book page / hero picture with its own key (X-Picture-Key). The server marks the key "drawing"
-- before it draws and keeps the answer when it is done; the same key again (the app was closed while it was drawn
-- and goes on later) gets the kept picture – free. Deleted when the app saved the book / hero (action kept-done) and
-- after a day anyway. Server only (service role). Safe to run again.
create table if not exists public.kept_pictures (
  user_id uuid not null references auth.users (id) on delete cascade,
  key text not null,
  status text not null default 'drawing' check (status in ('drawing', 'done')),
  response text,
  created_at timestamptz not null default now(),
  primary key (user_id, key)
);
create index if not exists kept_pictures_created_idx on public.kept_pictures (created_at);
alter table public.kept_pictures enable row level security;
revoke all on table public.kept_pictures from anon, authenticated;

-- Faster admin page (Dec 2026): one pass over each table instead of a sub-query per user / per day, and an index for
-- the admin charts (funnel, sources) and the daily picture cap, which look up activity by kind + time. Same results
-- and the same columns as before. Safe to run again.
create index if not exists activity_kind_created_idx on public.activity (kind, created_at desc);

create or replace function public.admin_user_stats()
returns table (
  id uuid, email text, name text, avatar_url text, approved boolean, created_at timestamptz,
  last_sign_in_at timestamptz, last_active timestamptz,
  heroes bigint, stories bigint, coloring bigint, images_today bigint, ai_week bigint, credits integer
) language sql stable security definer set search_path = public as $$
  with act as (
    select a.user_id,
      max(a.created_at) as last_active,
      count(*) filter (where a.kind = 'ai-image' and a.created_at > date_trunc('day', now())) as images_today,
      count(*) filter (where a.kind like 'ai-%' and a.created_at > now() - interval '7 days') as ai_week
    from public.activity a where a.user_id is not null group by a.user_id
  ),
  h as (select user_id, count(*) as n from public.heroes group by user_id),
  s as (select user_id, count(*) as n from public.stories group by user_id),
  c as (select user_id, count(*) as n from public.coloring_pages group by user_id)
  select p.id, p.email, p.name, p.avatar_url, p.approved, p.created_at,
    u.last_sign_in_at,
    act.last_active,
    coalesce(h.n, 0), coalesce(s.n, 0), coalesce(c.n, 0),
    coalesce(act.images_today, 0), coalesce(act.ai_week, 0),
    p.credits
  from public.profiles p
  left join auth.users u on u.id = p.id
  left join act on act.user_id = p.id
  left join h on h.user_id = p.id
  left join s on s.user_id = p.id
  left join c on c.user_id = p.id
  order by p.created_at desc;
$$;
revoke all on function public.admin_user_stats() from public, anon, authenticated;
grant execute on function public.admin_user_stats() to service_role;

create or replace function public.admin_overview()
returns jsonb language sql stable security definer set search_path = public as $$
  with today as (select date_trunc('day', now()) as t),
  recent as (
    select a.user_id, a.kind, a.created_at from public.activity a, today
    where a.created_at >= today.t - interval '13 days'
  ),
  per_day as (
    select date_trunc('day', created_at) as day,
      count(*) filter (where kind = 'ai-image') as images,
      count(*) filter (where kind in ('hero', 'story', 'coloring')) as creations,
      count(distinct user_id) as users
    from recent group by 1
  )
  select jsonb_build_object(
    'users', (select count(*) from public.profiles),
    'approved', (select count(*) from public.profiles where approved),
    'active_week', (select count(distinct user_id) from public.activity where created_at > now() - interval '7 days'),
    'active_today', (select count(distinct r.user_id) from recent r, today where r.created_at > today.t),
    'heroes', (select count(*) from public.heroes),
    'stories', (select count(*) from public.stories),
    'coloring', (select count(*) from public.coloring_pages),
    'images_today', (select count(*) from recent r, today where r.kind = 'ai-image' and r.created_at > today.t),
    'ai_today', (select count(*) from recent r, today where r.kind like 'ai-%' and r.created_at > today.t),
    'days', (
      select coalesce(jsonb_agg(jsonb_build_object(
          'day', g.day::date, 'images', coalesce(d.images, 0), 'creations', coalesce(d.creations, 0), 'users', coalesce(d.users, 0)
        ) order by g.day), '[]'::jsonb)
      from today, generate_series(today.t - interval '13 days', today.t, interval '1 day') as g(day)
      left join per_day d on d.day = g.day
    )
  );
$$;
revoke all on function public.admin_overview() from public, anon, authenticated;
grant execute on function public.admin_overview() to service_role;

-- ===================== "הפרופיל שלי" (Dec 2026) =====================
-- One row per user: nickname, picture (a hero id or a lab emoji – never a photo), how to address the child, age.
-- Same rule as the heroes: own row only, and only once approved. Deleted with the account (cascade).
create table if not exists public.lab_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade default auth.uid(),
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.lab_profiles enable row level security;
drop policy if exists "own profile" on public.lab_profiles;
create policy "own profile" on public.lab_profiles
  for all to authenticated
  using (auth.uid() = user_id and private.is_approved())
  with check (auth.uid() = user_id and private.is_approved());

-- ===================== 🏛️ Hall of Heroes (Dec 2026) =====================
-- A shared hall: every child may show ONE hero a week (a new one replaces the old). The week starts on Friday at
-- 12:00 Israel time; `week` = that Friday's date. Every entry waits for the owner's approval (Telegram buttons);
-- only approved entries are shown to everyone. The entry keeps its own COPY of the picture and the card's details, so
-- editing / deleting the hero later does not change the hall. duels / wins = the hero duels (a later stage).
-- Server only (service role): no policies for users. Deleted with the account (cascade). Safe to run again.
create table if not exists public.hall_entries (
  id uuid primary key default gen_random_uuid(),
  week text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  hero_id text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'removed')),
  hero jsonb not null,
  picture text not null,
  nickname text not null,
  emoji text not null default '',
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  duels integer not null default 0,
  wins integer not null default 0,
  unique (week, user_id)
);
create index if not exists hall_entries_week_status_idx on public.hall_entries (week, status);
alter table public.hall_entries enable row level security;
revoke all on table public.hall_entries from anon, authenticated;

-- ⚔️ Hall duels (stage 2): the server draws two hall heroes for a child + a battle question; the child picks one.
-- Only a duel the server drew for that child can be answered, once. The first 20 answers of a child's day are
-- `counted` (they add to the heroes' duels / wins); after that the child may go on playing for fun.
-- Server only (service role). Deleted with the account / the hall entry (cascade). Safe to run again.
create table if not exists public.hall_duels (
  id uuid primary key default gen_random_uuid(),
  week text not null,
  day text not null,
  voter uuid not null references auth.users (id) on delete cascade,
  a uuid not null references public.hall_entries (id) on delete cascade,
  b uuid not null references public.hall_entries (id) on delete cascade,
  question text not null,
  pick uuid,
  counted boolean not null default false,
  created_at timestamptz not null default now(),
  voted_at timestamptz
);
create index if not exists hall_duels_voter_day_idx on public.hall_duels (voter, day);
alter table public.hall_duels enable row level security;
revoke all on table public.hall_duels from anon, authenticated;

-- A counted duel's result: +1 duel for both heroes, +1 win for the picked one – in one step (no lost counts).
-- Only heroes still approved and sent BEFORE the duel was drawn (a replaced hero starts from 0).
create or replace function public.hall_add_result(duel uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.hall_entries e
     set duels = e.duels + 1,
         wins = e.wins + case when e.id = d.pick then 1 else 0 end
    from public.hall_duels d
   where d.id = duel and d.counted and d.pick is not null
     and e.id in (d.a, d.b) and e.status = 'approved' and e.submitted_at <= d.created_at;
$$;
revoke execute on function public.hall_add_result(uuid) from public, anon, authenticated;
grant execute on function public.hall_add_result(uuid) to service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- 🦉 Hall battle questions read aloud by פרופסור ינשופי: recorded once on the admin page (one row per language +
-- question, the current voice only), served to every child by /api/lab?action=hall-voice. Server only.
create table if not exists public.hall_voices (
  lang text not null check (lang in ('he', 'en')),
  question text not null,
  version text not null,           -- voice + a fingerprint of the read text (the client asks for this exact version)
  audio text not null,             -- data:audio/wav;base64,…
  updated_at timestamptz not null default now(),
  primary key (lang, question)
);
alter table public.hall_voices enable row level security;
revoke all on public.hall_voices from anon, authenticated;
grant all on public.hall_voices to service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- 👑 The hall's weekly winner (stage 3): one row a week, made when the week closes (Friday 12:00 Israel time) –
-- 'pending' until the owner's Telegram ✅ (the crown, top of the hall the next week; then a second question: +5 credits
-- or none → `prize`) or ❌ ('skipped');
-- 'none' = no hero had enough duels. A copy of the hero's card (the entry may be removed later). Server only.
create table if not exists public.hall_winners (
  week date primary key,
  entry_id uuid references public.hall_entries (id) on delete set null,
  user_id uuid references auth.users (id) on delete set null,
  hero jsonb,
  nickname text,
  emoji text,
  submitted_at timestamptz,
  duels int not null default 0,
  wins int not null default 0,
  status text not null check (status in ('pending', 'approved', 'skipped', 'none')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
-- The owner's second question after ✅: the gift credits given (null = not decided yet, 0 = none).
alter table public.hall_winners add column if not exists prize int;
-- 👑 A winner set by hand on the admin page (mostly while the app is new), not by the week's duels.
alter table public.hall_winners add column if not exists manual boolean not null default false;
-- 🧪 Lab heroes (the owner's, shown every week, never winners): week = 'lab' and no user.
alter table public.hall_entries alter column user_id drop not null;
create index if not exists hall_winners_user on public.hall_winners (user_id);
alter table public.hall_winners enable row level security;
revoke all on public.hall_winners from anon, authenticated;
grant all on public.hall_winners to service_role;
