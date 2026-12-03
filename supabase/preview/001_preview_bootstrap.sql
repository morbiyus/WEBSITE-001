-- =====================================================================
-- VAZEDGAME — PREVIEW / TEST Supabase project ONLY
-- Project ref: ysxyibevfvibslmnzbvb
--
-- Creates the same profiles schema that production already has
-- (see supabase/migrations/001_create_profiles.sql): table, case-insensitive
-- unique username index, RLS policies and the signup trigger.
--
-- SAFETY: aborts if public.profiles already exists. Production already has
-- that table, so this script cannot change production even if it is pasted
-- into the wrong project. Nothing is dropped.
--
-- Run once in the TEST project's SQL Editor.
-- =====================================================================

begin;

do $guard$
begin
  if to_regclass('public.profiles') is not null then
    raise exception 'public.profiles already exists — this bootstrap is only for an empty TEST project. Nothing was changed.';
  end if;
end
$guard$;

-- 1. Table (same columns and types as production)
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade not null,
  username text not null,
  display_name text,
  avatar_url text,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  username_lower text generated always as (lower(username)) stored
);

-- 2. Case-insensitive unique username
create unique index profiles_username_unique on public.profiles (username_lower);

-- 3. Row Level Security
alter table public.profiles enable row level security;

create policy "Users can read own profile" on public.profiles
  for select using (auth.uid() = id);

create policy "Users can update own profile" on public.profiles
  for update using (auth.uid() = id);

-- Table privileges for the Data API. Newer Supabase projects do not grant
-- API roles access to tables created in SQL. Signed-in users need SELECT and
-- UPDATE (RLS above still limits them to their own row). anon gets nothing:
-- the app never reads profiles without a signed-in user.
grant select, update on public.profiles to authenticated;

-- 4. Profile creation on signup (same logic as production)
create or replace function public.handle_on_auth_user_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $func$
begin
  insert into public.profiles (id, username, created_at, updated_at)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data ->> 'username', ''),
      'vazed_user_' || substr(new.id::text, 1, 8)
    ),
    now(), now()
  );
  return new;
end;
$func$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_on_auth_user_created();

-- 5. Profiles for any users created in the test project before this script
insert into public.profiles (id, username, created_at, updated_at)
select u.id,
       coalesce(nullif(u.raw_user_meta_data ->> 'username', ''), 'vazed_user_' || substr(u.id::text, 1, 8)),
       u.created_at, now()
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict (id) do nothing;

commit;

-- Verify (read-only):
-- select policyname, cmd from pg_policies where tablename = 'profiles';
-- select tgname from pg_trigger where tgrelid = 'auth.users'::regclass and not tgisinternal;
