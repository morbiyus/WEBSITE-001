-- =====================================================================
-- VAZEDGAME — 006_domino_variants_text
--
-- Catalog text only: Domino now has two rule sets (101 and Telefon).
-- No schema change; the rule set lives in each room's state.
-- =====================================================================

begin;

update public.products
   set summary = 'İki növ: 101 və Telefon.',
       description = 'Altılıq domino iki növdə. 101: uduzan əlində qalan xalı yazır, 101-ə çatan uduzur. Telefon: ilk cüt daş "ev" olur və oyun dörd tərəfə gedir, ucların cəmi 5-ə bölünəndə xal yazılır, 365-ə ilk çatan qazanır. Bazardan daşı özün seçirsən. Kompüterə qarşı və ya dostunla onlayn; rəqibin daşları sənə görünmür.'
 where slug = 'domino';

commit;
