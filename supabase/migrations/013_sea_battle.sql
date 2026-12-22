-- =====================================================================
-- VAZEDGAME — 013_sea_battle
--
-- Dəniz döyüşü (Sea Battle) joins the board games: rooms may be opened for
-- it, and it appears in the catalog. The other three board games can now be
-- played by two people at one device, so their catalog texts say so.
--
-- Rooms and orders already in the database are not touched. One transaction;
-- running it again changes nothing.
-- =====================================================================

begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

-- ---------- rooms: one more game --------------------------------------------
-- The check on the game's name was written inside the table (005), so its name
-- was chosen by the database: find it by what it says.
do $rooms$
declare
  v_name text;
begin
  for v_name in
    select conname from pg_constraint
     where conrelid = 'public.game_rooms'::regclass
       and contype = 'c'
       and pg_get_constraintdef(oid) like '%sahmat%'
  loop
    execute format('alter table public.game_rooms drop constraint %I', v_name);
  end loop;
end
$rooms$;

alter table public.game_rooms
  add constraint game_rooms_game_check check (game in ('sahmat', 'nerd', 'domino', 'deniz-doyusu'));

-- ---------- catalog -----------------------------------------------------------
insert into public.products
  (slug, title, summary, description, kind, platform, region, price, availability, cover_url, is_published, sort_order)
values
  ('deniz-doyusu', 'Dəniz döyüşü', 'Sea Battle: gəmilərini gizlət, rəqibinkini vuraraq tap.',
   'Hər oyunçu 10 × 10 xanalıq dənizdə on gəmisini gizlədir, sonra növbə ilə rəqibin dənizinə atəş açır. Dəysə, yenə atır; boş çıxsa, növbə keçir. Rəqibin donanmasını birinci batıran qazanır. Kompüterə qarşı (üç çətinlik səviyyəsi), bir telefonda, planşetdə və ya kompüterdə iki nəfər, yaxud dostunla onlayn; rəqib gəmilərini heç vaxt görmür.',
   'browser', 'Brauzer', 'Bütün regionlar', 0, 'available', '/img/covers/deniz-doyusu.jpg', true, 65)
on conflict (slug) do nothing;

-- Only the sentence about whom to play with changes: whatever else was edited in
-- the admin panel stays.
update public.products
   set summary = replace(summary, 'Kompüterə qarşı və ya dostunla onlayn.', 'Kompüterə qarşı, bir cihazda iki nəfər və ya onlayn.'),
       description = replace(description, 'dostunu dəvət linki ilə', 'bir telefonda, planşetdə və ya kompüterdə iki nəfər də oynaya bilər, dostunu isə dəvət linki ilə')
 where slug = 'sahmat';

update public.products
   set description = replace(description, 'Kompüterə qarşı oyna və ya dostunla onlayn;', 'Kompüterə qarşı, bir cihazda iki nəfər və ya dostunla onlayn oyna;')
 where slug = 'nerd';

update public.products
   set description = replace(description, 'Kompüterə qarşı və ya dostunla onlayn;', 'Kompüterə qarşı, bir cihazda iki nəfər və ya dostunla onlayn;')
 where slug = 'domino';

commit;
