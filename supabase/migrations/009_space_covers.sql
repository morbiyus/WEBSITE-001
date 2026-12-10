-- =====================================================================
-- VAZEDGAME — 009_space_covers
--
-- New cover art for the seven free browser games: painted scenes set in
-- deep space (img/covers/<slug>.jpg). The old SVG covers stay in the
-- repository; only the address stored for each product changes.
-- updated_at is set by the products_set_updated_at trigger.
-- =====================================================================

update public.products
set cover_url = '/img/covers/' || slug || '.jpg'
where kind = 'browser'
  and slug in ('snake', 'klikleyici', 'yaddas', 'sahmat', 'nerd', 'domino', 'human-anatomy-aze');
