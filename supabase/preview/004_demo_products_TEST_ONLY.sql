-- =====================================================================
-- VAZEDGAME — demo products for the TEST project ONLY (Preview design review)
--
-- Fictional products with original abstract covers (img/demo/). They exist
-- so the catalog can be reviewed on Preview. NEVER run this on Production:
-- real products are added by an admin in the site's admin panel.
-- Lives in supabase/preview/, which the Supabase GitHub integration ignores.
-- =====================================================================
insert into public.products
  (slug, title, summary, description, kind, platform, region, price, availability, cover_url, is_published, sort_order)
values
  ('demo-polad-seher', 'Polad Şəhər', 'Gecə şəhərində açıq dünya macərası.',
   'Nümunə məhsul (TEST). Real məhsullar admin panelindən əlavə olunur.',
   'digital', 'PC (Steam)', 'Qlobal', 49.90, 'available', '/img/demo/demo-polad-seher.svg', true, 100),
  ('demo-xezer-yarisi', 'Xəzər Yarışı', 'Sahil yollarında sürət yarışı.',
   'Nümunə məhsul (TEST). Real məhsullar admin panelindən əlavə olunur.',
   'digital', 'PlayStation 5', 'Avropa', 69.00, 'available', '/img/demo/demo-xezer-yarisi.svg', true, 110),
  ('demo-dag-qalasi', 'Dağ Qalası', 'Qalanı qur, ərazini qoru.',
   'Nümunə məhsul (TEST). Real məhsullar admin panelindən əlavə olunur.',
   'digital', 'PC (Steam)', 'Qlobal', 24.50, 'available', '/img/demo/demo-dag-qalasi.svg', true, 120),
  ('demo-ulduz-limani', 'Ulduz Limanı', 'Kosmik ticarət və kəşf.',
   'Nümunə məhsul (TEST). Real məhsullar admin panelindən əlavə olunur.',
   'digital', 'Xbox Series X|S', 'Qlobal', 59.90, 'preorder', '/img/demo/demo-ulduz-limani.svg', true, 130),
  ('demo-gece-ovcusu', 'Gecə Ovçusu', 'Meşədə gizli ov.',
   'Nümunə məhsul (TEST). Real məhsullar admin panelindən əlavə olunur.',
   'digital', 'Nintendo Switch', 'Avropa', 39.00, 'out_of_stock', '/img/demo/demo-gece-ovcusu.svg', true, 140),
  ('demo-son-mudafie', 'Son Müdafiə', 'Komanda ilə qalanı müdafiə et.',
   'Nümunə məhsul (TEST). Real məhsullar admin panelindən əlavə olunur.',
   'digital', 'PlayStation 5', 'Türkiyə', 34.90, 'available', '/img/demo/demo-son-mudafie.svg', true, 150)
on conflict (slug) do nothing;
