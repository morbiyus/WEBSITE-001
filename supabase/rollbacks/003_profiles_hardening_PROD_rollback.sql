-- =====================================================================
-- VAZEDGAME — ROLLBACK for 003_profiles_hardening_PROD
--
-- Restores public.profiles to the Production state observed on 2026-12-03
-- (before 003). Use only if 003 causes a problem. Data is not touched.
-- Also used on the TEST project to recreate Production's state for a
-- rehearsal of 003.
-- =====================================================================

begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

-- 1. Privileges as they were: API roles had TRUNCATE, REFERENCES, TRIGGER,
--    MAINTAIN only (no SELECT/INSERT/UPDATE/DELETE, no column grants).
revoke all privileges on table public.profiles from anon, authenticated;
grant truncate, references, trigger, maintain on table public.profiles to anon, authenticated;

-- 2. Update policy without an explicit WITH CHECK (Postgres then reuses USING).
drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile" on public.profiles
  for update using (auth.uid() = id);

-- 3. Constraints.
alter table public.profiles drop constraint if exists profiles_username_format;
alter table public.profiles drop constraint if exists profiles_display_name_len;
alter table public.profiles drop constraint if exists profiles_avatar_url_format;

-- 4. updated_at trigger.
drop trigger if exists profiles_set_updated_at on public.profiles;
drop function if exists public.set_profiles_updated_at();

-- 5. Original signup trigger function (from 001_create_profiles.sql).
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
grant execute on function public.handle_on_auth_user_created() to public;

commit;
