-- =====================================================================
-- VAZEDGAME — 005_game_rooms
--
-- Online rooms for Şahmat, Nərd and Domino (two players).
--
-- The server (api/rooms.js) is the referee: it validates every move with
-- the shared rules engines, rolls the dice and deals the tiles. The room
-- state can contain hidden information (domino hands, the boneyard), so the
-- table has no API grants at all. Every function below requires the game
-- server secret, which only the API knows (Vercel env GAME_SERVER_SECRET)
-- and which lives in the non-exposed `private` schema. A signed-in user who
-- calls these functions directly cannot read hands or write moves.
--
-- Neither the secret nor its hash is part of this file. The table stores only
-- the SHA-256 (hex) of the secret, so the secret itself never enters the
-- database. Set it once per project (see README, "Onlayn oyunlar"):
--   insert into private.app_secrets (name, value) values ('game_server', '<sha256 hex>')
--   on conflict (name) do update set value = excluded.value;
--
-- Also adds the three board games to the catalog. One transaction; stops
-- without changes if already applied.
-- =====================================================================

begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

do $guard$
begin
  if to_regclass('public.game_rooms') is not null then
    raise exception '005_game_rooms appears to be applied already. Nothing was changed.';
  end if;
end
$guard$;

-- ---------- server secret (non-exposed schema) ---------------------------
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.app_secrets (
  name text primary key,
  value text not null check (value ~ '^[0-9a-f]{64}$')  -- sha256 hex
);
revoke all on table private.app_secrets from public, anon, authenticated;

create or replace function private.require_game_secret(p_secret text)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_secret is null or char_length(p_secret) < 32 or not exists (
    select 1 from private.app_secrets
     where name = 'game_server'
       and value = encode(sha256(convert_to(p_secret, 'UTF8')), 'hex')
  ) then
    raise exception using errcode = 'P0001', message = 'SERVER_SECRET';
  end if;
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'NOT_AUTHENTICATED';
  end if;
end;
$$;
revoke all on function private.require_game_secret(text) from public, anon, authenticated;

-- ---------- rooms ---------------------------------------------------------
create table public.game_rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{6}$'),
  game text not null check (game in ('sahmat', 'nerd', 'domino')),
  status text not null default 'waiting' check (status in ('waiting', 'playing', 'finished')),
  host_id uuid not null references auth.users (id) on delete cascade,
  guest_id uuid references auth.users (id) on delete cascade,
  state jsonb not null,
  version integer not null default 0,
  result jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (guest_id is null or guest_id <> host_id)
);
create index game_rooms_host_idx on public.game_rooms (host_id, updated_at desc);
create index game_rooms_guest_idx on public.game_rooms (guest_id, updated_at desc);
create index game_rooms_status_idx on public.game_rooms (status, updated_at);
create trigger game_rooms_set_updated_at before update on public.game_rooms
  for each row execute function public.set_updated_at();

alter table public.game_rooms enable row level security;
revoke all on table public.game_rooms from anon, authenticated;

-- Room as JSON for the server, with both players' usernames.
create or replace function private.room_json(r public.game_rooms)
returns json
language sql
stable
security definer
set search_path = ''
as $$
  select json_build_object(
    'id', r.id, 'code', r.code, 'game', r.game, 'status', r.status,
    'host_id', r.host_id, 'guest_id', r.guest_id, 'state', r.state,
    'version', r.version, 'result', r.result,
    'created_at', r.created_at, 'updated_at', r.updated_at,
    'host_name', (select username from public.profiles where id = r.host_id),
    'guest_name', (select username from public.profiles where id = r.guest_id)
  );
$$;
revoke all on function private.room_json(public.game_rooms) from public, anon, authenticated;

create or replace function public.game_room_create(p_secret text, p_game text, p_code text, p_state jsonb)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room public.game_rooms;
begin
  perform private.require_game_secret(p_secret);
  if (select count(*) from public.game_rooms
      where host_id = auth.uid() and status in ('waiting', 'playing')) >= 10 then
    raise exception using errcode = 'P0001', message = 'TOO_MANY_ROOMS';
  end if;
  -- Housekeeping: forget rooms nobody joined, and old finished games.
  delete from public.game_rooms
   where (status = 'waiting' and updated_at < now() - interval '2 days')
      or (status = 'finished' and updated_at < now() - interval '30 days');
  insert into public.game_rooms (code, game, host_id, state)
  values (p_code, p_game, auth.uid(), p_state)
  returning * into v_room;
  return private.room_json(v_room);
end;
$$;

create or replace function public.game_room_join(p_secret text, p_code text)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room public.game_rooms;
begin
  perform private.require_game_secret(p_secret);
  select * into v_room from public.game_rooms where code = upper(btrim(p_code)) for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'ROOM_NOT_FOUND';
  end if;
  if v_room.host_id = auth.uid() or v_room.guest_id = auth.uid() then
    return private.room_json(v_room);
  end if;
  if v_room.guest_id is not null or v_room.status <> 'waiting' then
    raise exception using errcode = 'P0001', message = 'ROOM_FULL';
  end if;
  update public.game_rooms
     set guest_id = auth.uid(), status = 'playing', version = version + 1
   where id = v_room.id
  returning * into v_room;
  return private.room_json(v_room);
end;
$$;

create or replace function public.game_room_get(p_secret text, p_id uuid)
returns json
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_room public.game_rooms;
begin
  perform private.require_game_secret(p_secret);
  select * into v_room from public.game_rooms
   where id = p_id and (host_id = auth.uid() or guest_id = auth.uid());
  if not found then
    raise exception using errcode = 'P0001', message = 'ROOM_NOT_FOUND';
  end if;
  return private.room_json(v_room);
end;
$$;

-- Optimistic concurrency: the write succeeds only if nobody moved since
-- the server read the room (p_version).
create or replace function public.game_room_save(
  p_secret text, p_id uuid, p_version integer, p_state jsonb, p_status text, p_result jsonb default null
)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room public.game_rooms;
begin
  perform private.require_game_secret(p_secret);
  if p_status not in ('playing', 'finished') then
    raise exception using errcode = 'P0001', message = 'INVALID_STATUS';
  end if;
  update public.game_rooms
     set state = p_state, status = p_status, result = p_result, version = version + 1
   where id = p_id and version = p_version and guest_id is not null
     and (host_id = auth.uid() or guest_id = auth.uid())
  returning * into v_room;
  if not found then
    if exists (select 1 from public.game_rooms where id = p_id and (host_id = auth.uid() or guest_id = auth.uid())) then
      raise exception using errcode = 'P0001', message = 'VERSION_CONFLICT';
    end if;
    raise exception using errcode = 'P0001', message = 'ROOM_NOT_FOUND';
  end if;
  return private.room_json(v_room);
end;
$$;

create or replace function public.game_room_list(p_secret text)
returns json
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_game_secret(p_secret);
  return coalesce((
    select json_agg(json_build_object(
      'id', r.id, 'code', r.code, 'game', r.game, 'status', r.status, 'updated_at', r.updated_at,
      'is_host', r.host_id = auth.uid(),
      'opponent', (select username from public.profiles
                    where id = case when r.host_id = auth.uid() then r.guest_id else r.host_id end)
    ) order by r.updated_at desc)
    from (
      select * from public.game_rooms
       where (host_id = auth.uid() or guest_id = auth.uid())
         and (status in ('waiting', 'playing') or updated_at > now() - interval '1 day')
       order by updated_at desc
       limit 20
    ) r
  ), '[]'::json);
end;
$$;

revoke all on function public.game_room_create(text, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.game_room_join(text, text) from public, anon, authenticated;
revoke all on function public.game_room_get(text, uuid) from public, anon, authenticated;
revoke all on function public.game_room_save(text, uuid, integer, jsonb, text, jsonb) from public, anon, authenticated;
revoke all on function public.game_room_list(text) from public, anon, authenticated;
grant execute on function public.game_room_create(text, text, text, jsonb) to authenticated;
grant execute on function public.game_room_join(text, text) to authenticated;
grant execute on function public.game_room_get(text, uuid) to authenticated;
grant execute on function public.game_room_save(text, uuid, integer, jsonb, text, jsonb) to authenticated;
grant execute on function public.game_room_list(text) to authenticated;

-- ---------- catalog: the three board games --------------------------------
insert into public.products
  (slug, title, summary, description, kind, platform, region, price, availability, cover_url, is_published, sort_order)
values
  ('sahmat', 'Şahmat', 'Kompüterə qarşı və ya dostunla onlayn.',
   'Tam qaydalarla şahmat: rokirovka, keçərkən vurma, piyadanın çevrilməsi, pat və təkrar. Kompüterin üç çətinlik səviyyəsi var; dostunu dəvət linki ilə onlayn oyuna çağır.',
   'browser', 'Brauzer', 'Bütün regionlar', 0, 'available', '/img/covers/sahmat.svg', true, 40),
  ('nerd', 'Nərd', 'Qısa nərd: zər at, daşları evə gətir.',
   'Klassik qısa nərd: daş vurmaq, bar, evdən çıxarma və mars. Kompüterə qarşı oyna və ya dostunla onlayn; onlayn oyunda zəri server atır.',
   'browser', 'Brauzer', 'Bütün regionlar', 0, 'available', '/img/covers/nerd.svg', true, 50),
  ('domino', 'Domino', '101 xala qədər, iki nəfərlik.',
   'Altılıq domino: 7 daş, bazar, bağlanan oyun və 101 xala qədər raundlar. Kompüterə qarşı və ya dostunla onlayn; rəqibin daşları sənə görünmür.',
   'browser', 'Brauzer', 'Bütün regionlar', 0, 'available', '/img/covers/domino.svg', true, 60)
on conflict (slug) do nothing;

commit;
