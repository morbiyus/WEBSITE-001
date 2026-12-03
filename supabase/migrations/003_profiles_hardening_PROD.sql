-- =====================================================================
-- VAZEDGAME — 003_profiles_hardening_PROD
--
-- Written for the PRODUCTION project's observed state (2026-12-03):
--   * anon/authenticated have no SELECT/INSERT/UPDATE/DELETE on profiles,
--     but do have TRUNCATE, REFERENCES, TRIGGER and MAINTAIN (PG17).
--   * UPDATE policy has no explicit WITH CHECK.
--   * No CHECK constraints, no profiles triggers.
--   * Signup trigger does not validate the username.
--   * 10 profiles, all valid (vazed_user_xxxxxxxx fallback names).
--
-- What the application needs (see api/_lib/supabase.js):
--   * authenticated: SELECT on its own row (getOwnProfile). Nothing else.
--   * anon: nothing.
--   * Rows are inserted by the SECURITY DEFINER signup trigger and removed by
--     ON DELETE CASCADE, so no API role needs INSERT or DELETE.
--   * No code updates profiles yet, so NO UPDATE privilege is granted here.
--     Grant it together with the profile-editing feature.
--
-- Deliberately NOT done:
--   * FORCE ROW LEVEL SECURITY — no benefit (API roles never own the table)
--     and it would make the signup trigger depend on owner BYPASSRLS.
--   * Any change to postgres or service_role privileges.
--
-- Safe to run while the old app (main@195329c) is live: that version never
-- reads profiles through the API. Runs in one transaction with a short lock
-- timeout; if anything fails, nothing changes. Rollback:
-- supabase/rollbacks/003_profiles_hardening_PROD_rollback.sql (kept outside
-- supabase/migrations so the Supabase GitHub integration never runs it)
-- =====================================================================

begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

-- Guard: stop (and change nothing) if this migration was already applied.
do $guard$
begin
  if exists (select 1 from pg_constraint
             where conrelid = 'public.profiles'::regclass
               and conname in ('profiles_username_format',
                               'profiles_display_name_len',
                               'profiles_avatar_url_format'))
     or exists (select 1 from pg_trigger
                where tgrelid = 'public.profiles'::regclass
                  and tgname = 'profiles_set_updated_at') then
    raise exception '003_profiles_hardening_PROD appears to be applied already. Nothing was changed.';
  end if;
end
$guard$;

-- 1. Privileges: start from nothing for the API roles, then grant exactly
--    what the app uses. (MAINTAIN exists in PostgreSQL 17+.)
revoke all privileges on table public.profiles from anon, authenticated;
grant select on table public.profiles to authenticated;

-- 2. Explicit row check on the (currently unused) update policy.
alter policy "Users can update own profile" on public.profiles
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- 3. Data constraints. All existing rows were verified to pass.
alter table public.profiles
  add constraint profiles_username_format
    check (username ~ '^[A-Za-z0-9_]{3,30}$') not valid,
  add constraint profiles_display_name_len
    check (display_name is null or char_length(display_name) between 1 and 60) not valid,
  add constraint profiles_avatar_url_format
    check (avatar_url is null or (char_length(avatar_url) <= 500 and avatar_url like 'https://%')) not valid;
alter table public.profiles validate constraint profiles_username_format;
alter table public.profiles validate constraint profiles_display_name_len;
alter table public.profiles validate constraint profiles_avatar_url_format;

-- 4. Keep updated_at current on any future update.
create or replace function public.set_profiles_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.set_profiles_updated_at() from public, anon, authenticated;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_profiles_updated_at();

-- 5. Signup trigger: a malformed username in metadata (only possible by
--    calling Supabase Auth directly, bypassing /api/auth/register) falls back
--    to vazed_user_xxxxxxxx instead of failing or being stored. A valid but
--    TAKEN username still fails signup on purpose; the API reports it as
--    USERNAME_TAKEN. CREATE OR REPLACE keeps on_auth_user_created bound.
create or replace function public.handle_on_auth_user_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $func$
declare
  v_username text := nullif(new.raw_user_meta_data ->> 'username', '');
begin
  if v_username is null or v_username !~ '^[A-Za-z0-9_]{3,30}$' then
    v_username := 'vazed_user_' || substr(new.id::text, 1, 8);
  end if;
  insert into public.profiles (id, username, created_at, updated_at)
  values (new.id, v_username, now(), now());
  return new;
end;
$func$;
-- Trigger functions are not meant to be called through the API.
revoke all on function public.handle_on_auth_user_created() from public, anon, authenticated;

commit;

-- ---------- READ-ONLY VERIFICATION (run after commit) ----------------
-- Expected: {postgres=arwdDxtm/postgres,authenticated=r/postgres,service_role=Dxtm/postgres}
-- select relacl from pg_class where oid = 'public.profiles'::regclass;
-- Expected: three constraints, all validated.
-- select conname, convalidated from pg_constraint where conrelid = 'public.profiles'::regclass and contype = 'c';
-- Expected: UPDATE policy with qual and with_check = (auth.uid() = id).
-- select policyname, cmd, qual, with_check from pg_policies where schemaname = 'public' and tablename = 'profiles';
-- Expected: profiles_set_updated_at.
-- select tgname from pg_trigger where tgrelid = 'public.profiles'::regclass and not tgisinternal;
