-- =====================================================================
-- VAZEDGAME — 007_human_anatomy_game
--
-- Catalog only: adds the free browser game Human Anatomy AZE (#/oyna/human-anatomy-aze).
-- No schema change. If the product is there already, nothing changes.
-- =====================================================================

begin;

insert into public.products
  (slug, title, summary, description, kind, platform, region, price, availability, cover_url, is_published, sort_order)
values
  ('human-anatomy-aze', 'Human Anatomy AZE', 'İnsan bədəninin fizika laboratoriyası: vur, at, partlat, sonra müalicə et.',
   'Fiziki modeli olan insan fiquru üzərində sınaq laboratoriyası. On alət: tut və at, zərbə, tapança, partlayış, top, kürə, qutu, platforma, sil və müalicə. Hər zərbə orqanlara, sümüklərə və həyati göstəricilərə təsir edir: nəbz, tənəffüs, oksigen və şüur canlı izlənilir. "Anatomiya" görünüşü sümükləri və orqanları göstərir. Üç səhnə (laboratoriya, pilləkən, qüllə), üç cazibə (Yer, Mars, Ay) və yavaş hərəkət. Qan effektləri var: zərbədə və güllədə qan sıçrayır, yaralar qanayır; istəsən "Qan" düyməsi ilə söndürə bilərsən.',
   'browser', 'Brauzer', 'Bütün regionlar', 0, 'available', '/img/covers/human-anatomy-aze.svg', true, 70)
on conflict (slug) do nothing;

commit;
