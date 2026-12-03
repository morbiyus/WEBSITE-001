-- =====================================================================
-- VAZEDGAME — 004_store
--
-- Adds the store: products, orders, admins, and the RPC functions the API
-- uses. Everything a client can change goes through SECURITY DEFINER
-- functions that validate input and read prices from the database, so a
-- client can never set its own price, owner or status.
--
-- Privileges (anon = signed out, authenticated = signed in):
--   products  : SELECT for both; RLS shows published rows (admins see all)
--   orders    : SELECT for authenticated; RLS shows own rows (admins see all)
--   admins    : nothing (managed in the SQL editor only)
--   functions : EXECUTE only where listed below
--
-- Payment is not online: an order is a request. The admin confirms it,
-- arranges payment and delivery, and moves it through the statuses.
--
-- Safe while the previous app is live (it never touches these objects).
-- One transaction; stops without changes if it was already applied.
-- =====================================================================

begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

do $guard$
begin
  if to_regclass('public.products') is not null or to_regclass('public.orders') is not null then
    raise exception '004_store appears to be applied already. Nothing was changed.';
  end if;
end
$guard$;

-- ---------- shared trigger function ----------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.set_updated_at() from public, anon, authenticated;

-- ---------- admins -----------------------------------------------------
-- Add an admin in the SQL editor:
--   insert into public.admins (user_id) select id from auth.users where email = '...';
create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
revoke all on table public.admins from anon, authenticated;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- ---------- products ---------------------------------------------------
create table public.products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique
    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 60),
  title text not null check (char_length(btrim(title)) between 1 and 80),
  summary text check (summary is null or char_length(summary) <= 200),
  description text check (description is null or char_length(description) <= 4000),
  kind text not null check (kind in ('browser', 'digital')),
  platform text not null check (char_length(btrim(platform)) between 1 and 40),
  region text not null check (char_length(btrim(region)) between 1 and 40),
  price numeric(10, 2) not null default 0 check (price >= 0 and price <= 100000),
  currency text not null default 'AZN' check (currency = 'AZN'),
  availability text not null default 'available'
    check (availability in ('available', 'preorder', 'out_of_stock')),
  cover_url text check (
    cover_url is null
    or (char_length(cover_url) <= 500 and (cover_url like 'https://%' or cover_url ~ '^/img/[a-z0-9/_.-]+$'))
  ),
  is_published boolean not null default false,
  sort_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index products_listing_idx on public.products (is_published, sort_order, created_at desc);
create trigger products_set_updated_at before update on public.products
  for each row execute function public.set_updated_at();

alter table public.products enable row level security;
revoke all on table public.products from anon, authenticated;
grant select on table public.products to anon, authenticated;
create policy "Published products are visible" on public.products
  for select to anon
  using (is_published);
create policy "Published products are visible, admins see all" on public.products
  for select to authenticated
  using (is_published or (select public.is_admin()));

-- ---------- orders -----------------------------------------------------
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_no bigint generated always as identity (start with 1001) unique,
  user_id uuid not null references auth.users (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  -- Snapshot of what was ordered, so later product edits do not change it.
  product_slug text not null,
  product_title text not null,
  product_platform text not null,
  product_region text not null,
  product_cover_url text,
  unit_price numeric(10, 2) not null check (unit_price >= 0),
  currency text not null default 'AZN',
  status text not null default 'pending'
    check (status in ('pending', 'confirmed', 'completed', 'cancelled')),
  customer_note text check (customer_note is null or char_length(customer_note) <= 500),
  admin_note text check (admin_note is null or char_length(admin_note) <= 500),
  status_changed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index orders_user_idx on public.orders (user_id, created_at desc);
create index orders_status_idx on public.orders (status, created_at desc);
create index orders_product_idx on public.orders (product_id);
create trigger orders_set_updated_at before update on public.orders
  for each row execute function public.set_updated_at();

alter table public.orders enable row level security;
revoke all on table public.orders from anon, authenticated;
grant select on table public.orders to authenticated;
create policy "Users see their own orders" on public.orders
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

-- ---------- customer functions ------------------------------------------
create or replace function public.create_order(p_slug text, p_note text default null)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_product public.products;
  v_pending integer;
  v_order public.orders;
begin
  if v_uid is null then
    raise exception using errcode = 'P0001', message = 'NOT_AUTHENTICATED';
  end if;
  if v_note is not null and char_length(v_note) > 500 then
    raise exception using errcode = 'P0001', message = 'NOTE_TOO_LONG';
  end if;

  select * into v_product from public.products
  where slug = p_slug and is_published and kind = 'digital';
  if not found then
    raise exception using errcode = 'P0001', message = 'PRODUCT_NOT_FOUND';
  end if;
  if v_product.availability = 'out_of_stock' then
    raise exception using errcode = 'P0001', message = 'PRODUCT_UNAVAILABLE';
  end if;

  select count(*) into v_pending from public.orders where user_id = v_uid and status = 'pending';
  if v_pending >= 5 then
    raise exception using errcode = 'P0001', message = 'TOO_MANY_PENDING';
  end if;

  insert into public.orders (
    user_id, product_id, product_slug, product_title, product_platform, product_region,
    product_cover_url, unit_price, currency, customer_note
  ) values (
    v_uid, v_product.id, v_product.slug, v_product.title, v_product.platform, v_product.region,
    v_product.cover_url, v_product.price, v_product.currency, v_note
  )
  returning * into v_order;
  return v_order;
end;
$$;

create or replace function public.cancel_order(p_id uuid)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'NOT_AUTHENTICATED';
  end if;
  update public.orders
     set status = 'cancelled', status_changed_at = now()
   where id = p_id and user_id = auth.uid() and status = 'pending'
  returning * into v_order;
  if not found then
    if exists (select 1 from public.orders where id = p_id and user_id = auth.uid()) then
      raise exception using errcode = 'P0001', message = 'ORDER_NOT_CANCELLABLE';
    end if;
    raise exception using errcode = 'P0001', message = 'ORDER_NOT_FOUND';
  end if;
  return v_order;
end;
$$;

-- Username and display name. The profiles CHECK constraints (003) and the
-- unique index still apply; a taken name raises 23505 on
-- profiles_username_unique, which the API reports as USERNAME_TAKEN.
create or replace function public.update_my_profile(p_username text, p_display_name text default null)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_username text := btrim(coalesce(p_username, ''));
  v_display text := nullif(btrim(coalesce(p_display_name, '')), '');
  v_row public.profiles;
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'NOT_AUTHENTICATED';
  end if;
  if v_username !~ '^[A-Za-z0-9_]{3,30}$' then
    raise exception using errcode = 'P0001', message = 'INVALID_USERNAME';
  end if;
  if v_display is not null and char_length(v_display) > 60 then
    raise exception using errcode = 'P0001', message = 'INVALID_DISPLAY_NAME';
  end if;
  update public.profiles
     set username = v_username, display_name = v_display
   where id = auth.uid()
  returning * into v_row;
  if not found then
    raise exception using errcode = 'P0001', message = 'PROFILE_NOT_FOUND';
  end if;
  return json_build_object('username', v_row.username, 'display_name', v_row.display_name);
end;
$$;

-- ---------- admin functions ---------------------------------------------
create or replace function public.admin_list_orders(p_status text default null)
returns table (
  id uuid, order_no bigint, status text, product_slug text, product_title text,
  product_platform text, product_region text, unit_price numeric, currency text,
  customer_note text, admin_note text, created_at timestamptz, status_changed_at timestamptz,
  customer_email text, customer_username text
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
    select o.id, o.order_no, o.status, o.product_slug, o.product_title, o.product_platform,
           o.product_region, o.unit_price, o.currency, o.customer_note, o.admin_note,
           o.created_at, o.status_changed_at, u.email::text, p.username
      from public.orders o
      join auth.users u on u.id = o.user_id
      left join public.profiles p on p.id = o.user_id
     where p_status is null or o.status = p_status
     order by o.created_at desc
     limit 500;
end;
$$;

create or replace function public.admin_set_order_status(p_id uuid, p_status text, p_admin_note text default null)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_note text := nullif(btrim(coalesce(p_admin_note, '')), '');
  v_order public.orders;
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
  update public.orders
     set status = p_status,
         admin_note = v_note,
         status_changed_at = case when status = p_status then status_changed_at else now() end
   where id = p_id
  returning * into v_order;
  if not found then
    raise exception using errcode = 'P0001', message = 'ORDER_NOT_FOUND';
  end if;
  return v_order;
end;
$$;

create or replace function public.admin_save_product(p jsonb)
returns public.products
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.products;
  v_id uuid := nullif(p ->> 'id', '')::uuid;
begin
  if not public.is_admin() then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  if v_id is null then
    insert into public.products (
      slug, title, summary, description, kind, platform, region, price,
      availability, cover_url, is_published, sort_order
    ) values (
      p ->> 'slug', btrim(p ->> 'title'), nullif(btrim(coalesce(p ->> 'summary', '')), ''),
      nullif(btrim(coalesce(p ->> 'description', '')), ''), coalesce(p ->> 'kind', 'digital'),
      btrim(p ->> 'platform'), btrim(p ->> 'region'), coalesce((p ->> 'price')::numeric, 0),
      coalesce(p ->> 'availability', 'available'), nullif(btrim(coalesce(p ->> 'cover_url', '')), ''),
      coalesce((p ->> 'is_published')::boolean, false), coalesce((p ->> 'sort_order')::integer, 100)
    )
    returning * into v_row;
  else
    update public.products set
      slug = p ->> 'slug',
      title = btrim(p ->> 'title'),
      summary = nullif(btrim(coalesce(p ->> 'summary', '')), ''),
      description = nullif(btrim(coalesce(p ->> 'description', '')), ''),
      kind = coalesce(p ->> 'kind', kind),
      platform = btrim(p ->> 'platform'),
      region = btrim(p ->> 'region'),
      price = coalesce((p ->> 'price')::numeric, price),
      availability = coalesce(p ->> 'availability', availability),
      cover_url = nullif(btrim(coalesce(p ->> 'cover_url', '')), ''),
      is_published = coalesce((p ->> 'is_published')::boolean, is_published),
      sort_order = coalesce((p ->> 'sort_order')::integer, sort_order)
    where id = v_id
    returning * into v_row;
    if not found then
      raise exception using errcode = 'P0001', message = 'PRODUCT_NOT_FOUND';
    end if;
  end if;
  return v_row;
end;
$$;

-- Supabase grants EXECUTE on new public functions to anon/authenticated by
-- default; take it away and grant only what each function needs.
revoke all on function public.create_order(text, text) from public, anon, authenticated;
revoke all on function public.cancel_order(uuid) from public, anon, authenticated;
revoke all on function public.update_my_profile(text, text) from public, anon, authenticated;
revoke all on function public.admin_list_orders(text) from public, anon, authenticated;
revoke all on function public.admin_set_order_status(uuid, text, text) from public, anon, authenticated;
revoke all on function public.admin_save_product(jsonb) from public, anon, authenticated;
grant execute on function public.create_order(text, text) to authenticated;
grant execute on function public.cancel_order(uuid) to authenticated;
grant execute on function public.update_my_profile(text, text) to authenticated;
grant execute on function public.admin_list_orders(text) to authenticated;
grant execute on function public.admin_set_order_status(uuid, text, text) to authenticated;
grant execute on function public.admin_save_product(jsonb) to authenticated;

-- ---------- profiles policies: evaluate auth.uid() once per query ---------
alter policy "Users can read own profile" on public.profiles
  using ((select auth.uid()) = id);
alter policy "Users can update own profile" on public.profiles
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- ---------- the site's own browser games ---------------------------------
insert into public.products
  (slug, title, summary, description, kind, platform, region, price, availability, cover_url, is_published, sort_order)
values
  ('snake', 'Snake', 'Maneələrin arasından keç, yemi topla, rekordunu yenilə.',
   'Klassik ilan oyunu, VAZEDGAME üslubunda. Hər oyunda maneələr yenidən düzülür. Ox düymələri və ya telefonda sürüşdürmə ilə idarə olunur.',
   'browser', 'Brauzer', 'Bütün regionlar', 0, 'available', '/img/covers/snake.svg', true, 10),
  ('klikleyici', 'Klikləyici', '30 saniyədə hədəfi neçə dəfə vura bilərsən?',
   'Reaksiya oyunu: hədəf ekranda yerini dəyişir, sən isə onu mümkün qədər çox vurmalısan. Səhv klik xal aparır.',
   'browser', 'Brauzer', 'Bütün regionlar', 0, 'available', '/img/covers/klikleyici.svg', true, 20),
  ('yaddas', 'Yaddaş', 'Eyni kartları ən az gedişlə tap.',
   '16 kart, 8 cüt. Kartları çevir, cütləri tap və nəticəni ən az gedişlə bitir.',
   'browser', 'Brauzer', 'Bütün regionlar', 0, 'available', '/img/covers/yaddas.svg', true, 30)
on conflict (slug) do nothing;

commit;
