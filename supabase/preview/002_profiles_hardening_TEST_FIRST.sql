-- =====================================================================
-- VAZEDGAME — 002_profiles_hardening — run on the TEST project FIRST
-- (ysxyibevfvibslmnzbvb), after 001_preview_bootstrap.sql.
-- NOT yet approved for production. Production needs a separate review,
-- including the read-only checks in step 0, before it is ever run there.
-- Nothing here drops a table, index or existing policy, and nothing changes
-- the privileges of postgres or service_role.
-- =====================================================================

-- ---------- 0. READ-ONLY CHECKS (run first) --------------------------
-- 0a. Did signup usernames get stored? (Before this phase, register.js sent
--     the username in `options.data`, which the Auth REST API ignores, so
--     profiles probably got the vazed_user_xxxxxxxx fallback.)
select p.username, u.raw_user_meta_data ->> 'username' as requested_username, p.created_at
from auth.users u join public.profiles p on p.id = u.id
order by p.created_at;

-- 0b. Rows that would violate the new constraints (expect 0 rows each)
select id, username from public.profiles where username !~ '^[A-Za-z0-9_]{3,30}$';
select id from public.profiles
where (display_name is not null and char_length(display_name) not between 1 and 60)
   or (avatar_url is not null and (char_length(avatar_url) > 500 or avatar_url not like 'https://%'));

-- 0c. Current policies, grants and triggers
select policyname, cmd, qual, with_check from pg_policies where schemaname = 'public' and tablename = 'profiles';
select grantee, privilege_type from information_schema.role_table_grants
where table_schema = 'public' and table_name = 'profiles' and grantee in ('anon', 'authenticated')
order by grantee, privilege_type;
select grantee, privilege_type, column_name from information_schema.column_privileges
where table_schema = 'public' and table_name = 'profiles' and grantee in ('anon', 'authenticated')
order by grantee, privilege_type, column_name;
select tgname, pg_get_triggerdef(oid) from pg_trigger
where tgrelid = 'public.profiles'::regclass and not tgisinternal;

-- ---------- 1..6. CHANGES (only after review) -------------------------
-- One transaction: if any statement fails, nothing is changed.
begin;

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
    raise exception '002_profiles_hardening appears to be applied already. Nothing was changed.';
  end if;
end
$guard$;

-- 1. Data constraints: the database enforces the same rules as the API,
--    so direct Supabase REST calls with a user's own token cannot bypass them.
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

-- 2. Table privileges for the API roles (anon, authenticated only).
--    Revoking a table-level privilege also removes the same privilege from
--    every column, so these statements clear the column-level UPDATE and
--    REFERENCES entries as well.
-- 2a. Privileges no API client needs.
revoke truncate, references, trigger on table public.profiles from anon, authenticated;
-- 2b. No direct writes. Profile rows are inserted by the SECURITY DEFINER
--     signup trigger and removed by the ON DELETE CASCADE from auth.users.
revoke insert, update, delete on table public.profiles from anon, authenticated;
-- 2c. anon never reads profiles (the app reads them only with a user's token).
--     No-op if anon has no SELECT; guarantees it after this migration.
revoke select on table public.profiles from anon;
-- 2d. Signed-in users may change only these three columns, and RLS (step 3)
--     limits them to their own row. id, username_lower (generated),
--     created_at and updated_at become read-only for clients.
grant update (username, display_name, avatar_url) on table public.profiles to authenticated;
-- 2e. authenticated keeps its existing table-wide SELECT (not touched here);
--     the "Users can read own profile" policy limits it to the user's own row.

-- 3. Make the update policy's row check explicit.
alter policy "Users can update own profile" on public.profiles
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- 4. Maintain updated_at automatically. The BEFORE UPDATE trigger sets the
--    column itself, so clients need no UPDATE privilege on updated_at.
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
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_profiles_updated_at();

-- 5. Signup trigger: a malformed username in metadata (only possible by
--    calling Supabase directly, bypassing /api/auth/register) falls back to
--    vazed_user_xxxxxxxx instead of being stored. A valid but TAKEN username
--    still fails signup on purpose; the API reports it as USERNAME_TAKEN.
--    CREATE OR REPLACE keeps the existing on_auth_user_created trigger bound.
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

commit;

-- ---------- 6. READ-ONLY VERIFICATION (run after commit) ---------------
-- Expected table grants: authenticated -> SELECT only; anon -> none.
-- select grantee, privilege_type from information_schema.role_table_grants
-- where table_schema = 'public' and table_name = 'profiles' and grantee in ('anon', 'authenticated')
-- order by grantee, privilege_type;
-- Expected column grants: authenticated -> SELECT on every column (from the
-- table grant) and UPDATE on username, display_name, avatar_url only;
-- anon -> none.
-- select grantee, privilege_type, column_name from information_schema.column_privileges
-- where table_schema = 'public' and table_name = 'profiles' and grantee in ('anon', 'authenticated')
-- order by grantee, privilege_type, column_name;
-- Expected: three profiles_* check constraints, all validated.
-- select conname, convalidated from pg_constraint
-- where conrelid = 'public.profiles'::regclass and contype = 'c';
-- Expected: update policy with qual and with_check = (auth.uid() = id).
-- select policyname, cmd, qual, with_check from pg_policies
-- where schemaname = 'public' and tablename = 'profiles';
-- Expected: profiles_set_updated_at present.
-- select tgname from pg_trigger where tgrelid = 'public.profiles'::regclass and not tgisinternal;

-- ---------- NOT INCLUDED (decision needed later) ----------------------
-- Shared (cross-instance) rate limiting in Postgres. Doing it safely needs
-- the counters to be writable only by the server, which means adding a
-- SUPABASE_SERVICE_ROLE_KEY to Vercel (server-side only). Exposing a counter
-- function to the anon key would let anyone lock other users' accounts.
