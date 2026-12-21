-- =====================================================================
-- VAZEDGAME — 012_delta_force
--
-- Delta Force Delta Coin top-ups by player ID. They work exactly like the
-- PUBG Mobile UC top-ups of 008_pubg_uc, in tables of their own, so
-- nothing about the UC packages and orders changes:
--   delta_packages : the Delta Coin amounts on sale and their prices
--   delta_orders   : a cart checkout that needs no account
--
-- The amount columns keep the names they have for UC (uc, total_uc): here
-- they count Delta Coins. The same API code reads both games.
--
-- The customer sends only amounts and quantities; every price comes from
-- delta_packages. The customer has 15 seconds to withdraw the order; only
-- then does it reach the admin panel and the seller's e-mail.
--
-- Privileges (anon = signed out, authenticated = signed in):
--   delta_packages : SELECT for both; RLS shows active rows (admins see all)
--   delta_orders   : nothing; only the functions below
--
-- Prices: what Midasbuy asks in Azerbaijan, plus 25%.
-- Source: midasbuy.com/kat/az/buy/dfm as listed on 21 December 2026, at
-- 1.70 AZN a dollar. source_price keeps the original in AZN. The amounts
-- are the base Delta Coins, without Midasbuy's own bonus coins.
--
-- One transaction; stops without changes if it was already applied.
-- =====================================================================

begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

do $guard$
begin
  if to_regclass('public.delta_packages') is not null or to_regclass('public.delta_orders') is not null then
    raise exception '012_delta_force appears to be applied already. Nothing was changed.';
  end if;
end
$guard$;

-- ---------- packages -----------------------------------------------------
create table public.delta_packages (
  uc integer primary key check (uc between 1 and 100000),
  price numeric(10, 2) not null check (price > 0 and price <= 100000),
  source_price numeric(10, 2) check (source_price is null or (source_price > 0 and source_price <= 100000)),
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);
create trigger delta_packages_set_updated_at before update on public.delta_packages
  for each row execute function public.set_updated_at();

alter table public.delta_packages enable row level security;
revoke all on table public.delta_packages from anon, authenticated;
grant select on table public.delta_packages to anon, authenticated;
create policy "Active Delta Coin packages are visible" on public.delta_packages
  for select to anon
  using (is_active);
create policy "Active Delta Coin packages are visible, admins see all" on public.delta_packages
  for select to authenticated
  using (is_active or (select public.is_admin()));

with midasbuy (uc, usd) as (values
  (18, 0.29), (30, 0.49), (60, 0.89), (300, 4.49), (420, 6.19), (680, 8.79),
  (1280, 17.49), (1680, 21.99), (3280, 44.49), (6480, 88.99), (12960, 177.99), (19440, 266.99)
)
insert into public.delta_packages (uc, source_price, price)
select uc, round(usd * 1.70, 2), round(usd * 1.70 * 1.25, 2)
from midasbuy;

-- ---------- orders -------------------------------------------------------
create table public.delta_orders (
  id uuid primary key default gen_random_uuid(),
  order_no bigint generated always as identity (start with 20001) unique,
  player_id text not null check (player_id ~ '^[0-9]{5,20}$'),
  email text not null check (
    char_length(email) between 6 and 254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
  ),
  phone text not null check (phone ~ '^\+?[0-9]{7,15}$'),
  -- [{ "uc": 60, "qty": 2, "price": 2.41 }], prices as they were at checkout
  items jsonb not null check (jsonb_typeof(items) = 'array'),
  total_uc integer not null check (total_uc > 0),
  total numeric(10, 2) not null check (total > 0),
  currency text not null default 'AZN' check (currency = 'AZN'),
  -- withdrawn = the customer pressed X within the 15 seconds
  status text not null default 'pending'
    check (status in ('pending', 'withdrawn', 'confirmed', 'completed', 'cancelled')),
  cancel_hash text not null check (cancel_hash ~ '^[0-9a-f]{64}$'),
  cancel_until timestamptz not null,
  notified_at timestamptz,
  admin_note text check (admin_note is null or char_length(admin_note) <= 500),
  status_changed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index delta_orders_status_idx on public.delta_orders (status, created_at desc);
create index delta_orders_email_idx on public.delta_orders (email, created_at desc);
create index delta_orders_phone_idx on public.delta_orders (phone, created_at desc);
create trigger delta_orders_set_updated_at before update on public.delta_orders
  for each row execute function public.set_updated_at();

alter table public.delta_orders enable row level security;
revoke all on table public.delta_orders from anon, authenticated;

-- The 15 seconds and their 3 seconds of grace are the same as for UC:
-- public.uc_window_closed() from 008_pubg_uc.
create or replace function public.delta_order_json(o public.delta_orders)
returns json
language sql
stable
set search_path = ''
as $$
  select json_build_object(
    'id', o.id, 'order_no', o.order_no, 'status', o.status, 'items', o.items,
    'total_uc', o.total_uc, 'total', o.total, 'currency', o.currency,
    'player_id', o.player_id, 'admin_note', o.admin_note,
    'cancel_until', o.cancel_until, 'created_at', o.created_at, 'server_now', now()
  );
$$;
revoke all on function public.delta_order_json(public.delta_orders) from public, anon, authenticated;

-- ---------- customer functions --------------------------------------------
create or replace function public.delta_create_order(
  p_items jsonb, p_player_id text, p_email text, p_phone text, p_cancel_hash text
)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_player text := btrim(coalesce(p_player_id, ''));
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_phone text := regexp_replace(coalesce(p_phone, ''), '[[:space:]().-]', '', 'g');
  v_item jsonb;
  v_uc integer;
  v_qty integer;
  v_price numeric(10, 2);
  v_seen integer[] := '{}';
  v_lines jsonb := '[]'::jsonb;
  v_total numeric(10, 2) := 0;
  v_total_uc integer := 0;
  v_order public.delta_orders;
begin
  if v_player !~ '^[0-9]{5,20}$' then
    raise exception using errcode = 'P0001', message = 'INVALID_DELTA_ID';
  end if;
  if char_length(v_email) not between 6 and 254 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception using errcode = 'P0001', message = 'INVALID_EMAIL';
  end if;
  if v_phone !~ '^\+?[0-9]{7,15}$' then
    raise exception using errcode = 'P0001', message = 'INVALID_PHONE';
  end if;
  if coalesce(p_cancel_hash, '') !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = 'P0001', message = 'INVALID_REQUEST';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 20 then
    raise exception using errcode = 'P0001', message = 'INVALID_CART';
  end if;

  for v_item in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_item) <> 'object'
       or coalesce(v_item ->> 'uc', '') !~ '^[0-9]{1,6}$'
       or coalesce(v_item ->> 'qty', '') !~ '^[0-9]{1,2}$' then
      raise exception using errcode = 'P0001', message = 'INVALID_CART';
    end if;
    v_uc := (v_item ->> 'uc')::integer;
    v_qty := (v_item ->> 'qty')::integer;
    if v_qty not between 1 and 10 or v_uc = any (v_seen) then
      raise exception using errcode = 'P0001', message = 'INVALID_CART';
    end if;
    v_seen := v_seen || v_uc;

    select price into v_price from public.delta_packages where uc = v_uc and is_active;
    if not found then
      raise exception using errcode = 'P0001', message = 'UC_PACKAGE_UNAVAILABLE';
    end if;
    v_lines := v_lines || jsonb_build_array(jsonb_build_object('uc', v_uc, 'qty', v_qty, 'price', v_price));
    v_total := v_total + v_price * v_qty;
    v_total_uc := v_total_uc + v_uc * v_qty;
  end loop;

  -- Flood guard: the same contact, or everyone together, in a short time.
  if (select count(*) from public.delta_orders
       where (email = v_email or phone = v_phone) and created_at > now() - interval '10 minutes') >= 3
     or (select count(*) from public.delta_orders where created_at > now() - interval '1 minute') >= 30 then
    raise exception using errcode = 'P0001', message = 'TOO_MANY_ORDERS';
  end if;

  insert into public.delta_orders (player_id, email, phone, items, total_uc, total, cancel_hash, cancel_until)
  values (v_player, v_email, v_phone, v_lines, v_total_uc, v_total, p_cancel_hash, now() + interval '15 seconds')
  returning * into v_order;
  return public.delta_order_json(v_order);
end;
$$;

create or replace function public.delta_withdraw_order(p_id uuid, p_cancel_hash text)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.delta_orders;
begin
  update public.delta_orders
     set status = 'withdrawn', status_changed_at = now()
   where id = p_id and cancel_hash = p_cancel_hash and status = 'pending'
     and not public.uc_window_closed(cancel_until)
  returning * into v_order;
  if not found then
    if exists (select 1 from public.delta_orders where id = p_id and cancel_hash = p_cancel_hash) then
      raise exception using errcode = 'P0001', message = 'WITHDRAW_CLOSED';
    end if;
    raise exception using errcode = 'P0001', message = 'ORDER_NOT_FOUND';
  end if;
  return public.delta_order_json(v_order);
end;
$$;

-- Once the window has closed, hands the order to the server exactly once
-- so it can e-mail the seller. Null when it is too early, already sent,
-- withdrawn, or not this customer's order.
create or replace function public.delta_claim_notification(p_id uuid, p_cancel_hash text)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.delta_orders;
begin
  update public.delta_orders
     set notified_at = now()
   where id = p_id and cancel_hash = p_cancel_hash and status = 'pending'
     and notified_at is null and public.uc_window_closed(cancel_until)
  returning * into v_order;
  if not found then
    return null;
  end if;
  return json_build_object(
    'id', v_order.id, 'order_no', v_order.order_no, 'items', v_order.items,
    'total_uc', v_order.total_uc, 'total', v_order.total, 'currency', v_order.currency,
    'player_id', v_order.player_id, 'email', v_order.email, 'phone', v_order.phone,
    'created_at', v_order.created_at
  );
end;
$$;

create or replace function public.delta_order_status(p_id uuid, p_cancel_hash text)
returns json
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_order public.delta_orders;
begin
  select * into v_order from public.delta_orders where id = p_id and cancel_hash = p_cancel_hash;
  if not found then
    raise exception using errcode = 'P0001', message = 'ORDER_NOT_FOUND';
  end if;
  return public.delta_order_json(v_order);
end;
$$;

-- ---------- admin functions -------------------------------------------------
create or replace function public.admin_delta_list_orders(p_status text default null)
returns table (
  id uuid, order_no bigint, status text, player_id text, email text, phone text,
  items jsonb, total_uc integer, total numeric, currency text, admin_note text,
  created_at timestamptz, status_changed_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  return query
    select o.id, o.order_no, o.status, o.player_id, o.email, o.phone, o.items, o.total_uc,
           o.total, o.currency, o.admin_note, o.created_at, o.status_changed_at
      from public.delta_orders o
     where o.status <> 'withdrawn'
       and public.uc_window_closed(o.cancel_until)
       and (p_status is null or o.status = p_status)
     order by o.created_at desc
     limit 500;
end;
$$;

create or replace function public.admin_delta_set_status(p_id uuid, p_status text, p_admin_note text default null)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_note text := nullif(btrim(coalesce(p_admin_note, '')), '');
  v_order public.delta_orders;
begin
  if not public.is_admin() then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  if p_status not in ('pending', 'confirmed', 'completed', 'cancelled') then
    raise exception using errcode = 'P0001', message = 'INVALID_STATUS';
  end if;
  if v_note is not null and char_length(v_note) > 500 then
    raise exception using errcode = 'P0001', message = 'NOTE_TOO_LONG';
  end if;
  update public.delta_orders
     set status = p_status,
         admin_note = v_note,
         status_changed_at = case when status = p_status then status_changed_at else now() end
   where id = p_id and status <> 'withdrawn' and public.uc_window_closed(cancel_until)
  returning * into v_order;
  if not found then
    raise exception using errcode = 'P0001', message = 'ORDER_NOT_FOUND';
  end if;
  return public.delta_order_json(v_order);
end;
$$;

create or replace function public.admin_delta_save_package(
  p_uc integer, p_price numeric, p_source_price numeric default null, p_is_active boolean default true
)
returns public.delta_packages
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.delta_packages;
begin
  if not public.is_admin() then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  if p_uc is null or p_uc not between 1 and 100000
     or p_price is null or p_price <= 0 or p_price > 100000
     or (p_source_price is not null and (p_source_price <= 0 or p_source_price > 100000)) then
    raise exception using errcode = 'P0001', message = 'INVALID_PRICE';
  end if;
  insert into public.delta_packages (uc, price, source_price, is_active)
  values (p_uc, round(p_price, 2), round(p_source_price, 2), coalesce(p_is_active, true))
  on conflict (uc) do update
     set price = excluded.price, source_price = excluded.source_price, is_active = excluded.is_active
  returning * into v_row;
  return v_row;
end;
$$;

-- Supabase grants EXECUTE on new public functions to anon/authenticated by
-- default; take it away and grant only what each function needs.
revoke all on function public.delta_create_order(jsonb, text, text, text, text) from public, anon, authenticated;
revoke all on function public.delta_withdraw_order(uuid, text) from public, anon, authenticated;
revoke all on function public.delta_claim_notification(uuid, text) from public, anon, authenticated;
revoke all on function public.delta_order_status(uuid, text) from public, anon, authenticated;
revoke all on function public.admin_delta_list_orders(text) from public, anon, authenticated;
revoke all on function public.admin_delta_set_status(uuid, text, text) from public, anon, authenticated;
revoke all on function public.admin_delta_save_package(integer, numeric, numeric, boolean) from public, anon, authenticated;
grant execute on function public.delta_create_order(jsonb, text, text, text, text) to anon, authenticated;
grant execute on function public.delta_withdraw_order(uuid, text) to anon, authenticated;
grant execute on function public.delta_claim_notification(uuid, text) to anon, authenticated;
grant execute on function public.delta_order_status(uuid, text) to anon, authenticated;
grant execute on function public.admin_delta_list_orders(text) to authenticated;
grant execute on function public.admin_delta_set_status(uuid, text, text) to authenticated;
grant execute on function public.admin_delta_save_package(integer, numeric, numeric, boolean) to authenticated;

commit;
