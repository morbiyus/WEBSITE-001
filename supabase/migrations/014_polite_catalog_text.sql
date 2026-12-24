-- =====================================================================
-- VAZEDGAME — 014_polite_catalog_text
--
-- Catalog text only: the whole site now addresses the visitor as "siz", and
-- these are the game texts that still said "sən". No schema change.
--
-- Only the sentences that change are replaced: whatever else was edited in the
-- admin panel stays, and running the file again changes nothing.
-- =====================================================================

begin;

update public.products
   set summary = replace(summary, 'Maneələrin arasından keç, yemi topla, rekordunu yenilə.', 'Maneələrin arasından keçin, yemi toplayın, rekordunuzu yeniləyin.')
 where slug = 'snake';

update public.products
   set summary = replace(summary, 'neçə dəfə vura bilərsən?', 'neçə dəfə vura bilərsiniz?'),
       description = replace(description, 'sən isə onu mümkün qədər çox vurmalısan.', 'siz isə onu mümkün qədər çox vurmalısınız.')
 where slug = 'klikleyici';

update public.products
   set summary = replace(summary, 'Eyni kartları ən az gedişlə tap.', 'Eyni kartları ən az gedişlə tapın.'),
       description = replace(description, 'Kartları çevir, cütləri tap və nəticəni ən az gedişlə bitir.', 'Kartları çevirin, cütləri tapın və nəticəni ən az gedişlə bitirin.')
 where slug = 'yaddas';

update public.products
   set description = replace(description, 'dostunu isə dəvət linki ilə onlayn oyuna çağır.', 'dostunuzu isə dəvət linki ilə onlayn oyuna çağırın.')
 where slug = 'sahmat';

update public.products
   set summary = replace(summary, 'zəri qabla at.', 'zəri qabla atın.'),
       description = replace(replace(description,
         'Zəri qabı silkələyib özün atırsan və ya avtomatik.', 'Zəri qabı silkələyib özünüz atırsınız və ya avtomatik.'),
         'dostunla onlayn oyna;', 'dostunuzla onlayn oynayın;')
 where slug = 'nerd';

update public.products
   set description = replace(replace(description,
         'Bazardan daşı özün seçirsən.', 'Bazardan daşı özünüz seçirsiniz.'),
         'dostunla onlayn; rəqibin daşları sənə görünmür.', 'dostunuzla onlayn; rəqibin daşları sizə görünmür.')
 where slug = 'domino';

update public.products
   set summary = replace(summary, 'gəmilərini gizlət, rəqibinkini vuraraq tap.', 'gəmilərinizi gizlədin, rəqibinkini vuraraq tapın.'),
       description = replace(description, 'yaxud dostunla onlayn;', 'yaxud dostunuzla onlayn;')
 where slug = 'deniz-doyusu';

update public.products
   set summary = replace(summary, 'vur, at, partlat, sonra müalicə et.', 'vurun, atın, partladın, sonra müalicə edin.'),
       description = replace(description, 'istəsən "Qan" düyməsi ilə söndürə bilərsən.', 'istəsəniz, "Qan" düyməsi ilə söndürə bilərsiniz.')
 where slug = 'human-anatomy-aze';

commit;
