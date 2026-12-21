-- =====================================================================
-- VAZEDGAME — 011_uc_prices_midasbuy
--
-- UC prices: what Midasbuy asks in Azerbaijan, plus 20%.
-- Source: midasbuy.com/midasbuy/az/buy/pubgm on 21 December 2026, the
-- price a buyer pays there (after its 10% discount), at 1.70 AZN a dollar.
--
-- Midasbuy sells 60, 325, 660, 1800, 3850 and 8100 UC. The amounts in
-- between cost what their parts cost there: 120 = 60 + 60,
-- 385 = 325 + 60 and so on. It has nothing as small as 10 UC, so that
-- package keeps its price.
--
-- Data only. Orders already made keep the prices they were made with, and
-- a package taken off sale stays off sale.
-- =====================================================================

begin;

with midasbuy (uc, usd) as (values
  (60, 0.89), (325, 4.49), (660, 8.99), (1800, 22.49), (3850, 44.99), (8100, 89.99),
  (120, 0.89 * 2),
  (180, 0.89 * 3),
  (385, 4.49 + 0.89),
  (720, 8.99 + 0.89),
  (985, 8.99 + 4.49),
  (1320, 8.99 * 2)
)
update public.uc_packages p
   set source_price = round(m.usd * 1.70, 2),
       price = round(m.usd * 1.70 * 1.20, 2)
  from midasbuy m
 where p.uc = m.uc;

commit;
