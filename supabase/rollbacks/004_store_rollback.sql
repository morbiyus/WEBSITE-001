-- =====================================================================
-- VAZEDGAME — ROLLBACK for 004_store
--
-- DELETES ALL PRODUCTS, ORDERS AND ADMIN ENTRIES. Use only if the store
-- schema itself must be removed. To undo a bad app release, roll back the
-- Vercel deployment instead: the previous app ignores these tables, so 004
-- can stay in place.
-- Kept outside supabase/migrations so the GitHub integration never runs it.
-- =====================================================================
begin;
set local lock_timeout = '5s';

-- Functions first: they depend on the orders/products row types.
drop function if exists public.admin_save_product(jsonb);
drop function if exists public.admin_set_order_status(uuid, text, text);
drop function if exists public.admin_list_orders(text);
drop function if exists public.update_my_profile(text, text);
drop function if exists public.cancel_order(uuid);
drop function if exists public.create_order(text, text);
-- Tables (their policies use is_admin(), so drop them before it).
drop table if exists public.orders;
drop table if exists public.products;
drop function if exists public.is_admin();
drop table if exists public.admins;
drop function if exists public.set_updated_at();

-- profiles policies as they were after 003
alter policy "Users can read own profile" on public.profiles using (auth.uid() = id);
alter policy "Users can update own profile" on public.profiles
  using (auth.uid() = id)
  with check (auth.uid() = id);

commit;
