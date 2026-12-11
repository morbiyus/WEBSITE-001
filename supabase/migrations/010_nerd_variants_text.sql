-- =====================================================================
-- VAZEDGAME — 010_nerd_variants_text
--
-- Catalog text only: Nərd now has two rule sets (uzun, the default, and
-- qısa) and the dice are thrown from a cup. No schema change; the rule set
-- lives in each room's state.
-- =====================================================================

begin;

update public.products
   set summary = 'Uzun və qısa nərd: zəri qabla at.',
       description = 'Nərd iki növdə. Uzun nərd: bütün daşlar başdan başlayır, vurmaq yoxdur, başdan hər gedişdə bir daş götürülür. Qısa nərd: daş vurmaq, bar, evdən çıxarma, mars və koks. Zəri qabı silkələyib özün atırsan və ya avtomatik. Kompüterə qarşı oyna və ya dostunla onlayn; onlayn oyunda zəri server atır.'
 where slug = 'nerd';

commit;
