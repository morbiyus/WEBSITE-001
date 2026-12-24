# VAZEDGAME

Qara-qızılı lüks oyun platforması və rəqəmsal oyun mağazası: şahmat, nərd, domino və dəniz döyüşü (kompüterə qarşı, bir cihazda iki nəfər və dostla onlayn), Human Anatomy AZE fizika laboratoriyası, pulsuz brauzer oyunları, məhsul kataloqu, sifariş sistemi, istifadəçi profili və admin paneli.

- Canlı sayt: https://vazedgame.vercel.app
- Təklif və şikayət: vasifmikayilov00@gmail.com

## Nə var

| Bölmə | Ünvan | Qısaca |
|---|---|---|
| Ana səhifə | `#/` | 3D qartal, UC və Delta Coin, masa oyunları, sürətli oyunlar, mağazadakı yeni məhsullar (satışda olanda), azarkeş bölməsi, sifariş addımları |
| Kataloq | `#/katalog` | Əvvəl satışda olan platformalar və paketləri, sonda “Tezliklə satışda”; rəqəmsal oyunlarda axtarış, platforma, region, qiymət, mövcudluq. “Səbətə keç” birbaşa səbəti açır (`#/uc?sebet=1`) |
| Məhsul | `#/mehsul/<slug>` | Təfərrüatlar və sifariş forması |
| Sifariş | `#/sifaris/<id>` | Status xətti, məbləğ, qeydlər, gözləmədə olan sifarişi ləğv etmək |
| Profil | `#/profil` | Sifariş tarixçəsi, onlayn oyunlar, hesab məlumatları, istifadəçi adını dəyişmək |
| Masa oyunları | `#/oyna/sahmat`, `#/oyna/nerd`, `#/oyna/domino`, `#/oyna/deniz-doyusu` | Kompüterə qarşı (3 səviyyə), **bir cihazda iki nəfər** (telefon, planşet və ya kompüter) və ya dostla onlayn (otaq kodu / dəvət linki). Nərd iki növdə: **uzun** və **qısa**; zəri oyunçu qabı silkələyib özü atır (və ya “Avtomatik at”), hər nöqtənin kənarında lövhəyə kəsilmiş yarım halqa var və ilk daş ora oturur, həm sənin, həm rəqibin gedişi animasiya ilə sürüşür; zərlər bitəndə növbə özü keçir, növbəsində 2 dəqiqə gediş etməyən olsa oyun ləğv olunur (onlayn bunu server yoxlayır); 5 lövhə var, hər biri öz materialı və daşları ilə: Qara-qızılı (qara ağac və bürünc), Qoz ağacı (marketri), Yaşıl mahud (mahagon qutu), Lacivərd (əl tikişli dəri), Mərmər. Domino iki növdə: **101** və **Telefon** (qaydalar oyun səhifəsində); bazardan daşı oyunçu özü seçir, masadakı daşlar ekrana sığmayanda döngə edib qıvrılır. **Dəniz döyüşü** (Sea Battle): 10 × 10 xanada on gəmi (sürüklə, toxunuşla, klaviatura ilə və ya təsadüfi düz), sonra növbə ilə atəş; dəyən yenə atır |
| Pulsuz oyunlar | `#/oyunlar`, `#/oyna/<slug>` | Snake, Klikləyici, Yaddaş (rekordlar brauzerdə saxlanılır) |
| Human Anatomy AZE | `#/oyna/human-anatomy-aze` | İnsan bədəninin 2D fizika laboratoriyası: 10 alət (tut və at, zərbə, tapança, partlayış, top, kürə, qutu, platforma, sil, müalicə), 3 səhnə, 3 cazibə, yavaş hərəkət. Zədələr orqanlara, sümüklərə və həyati göstəricilərə təsir edir; “Anatomiya” görünüşü skeleti və orqanları göstərir. Qan: güclü zərbədə, güllədə və partlayışda sıçrayır, yara ürək döyündükcə qanayır və qanaxma zamanla zəifləyir, damcılar döşəməyə, pillələrə, masaya və platformalara düşüb iz qoyur; “Qan” düyməsi (Q) onu söndürür, seçim brauzerdə yadda qalır. Qan yalnız görüntüdür, həyati göstəricilərə təsir etmir. Telefonda alətlər fiqurun altındadır |
| Admin | `#/admin` | Bütün bölmələrin sifarişləri bir siyahıda (məhsul, UC, Delta Coin), hər biri öz bölməsində açılır; sifarişlərin statusu və satıcı qeydi; məhsul əlavə etmək və redaktə |
| Məlumat | `#/nece-isleyir`, `#/mexfilik` | Sifariş qaydası, məxfilik |

Telefon və planşetdə (900 px-ə qədər) əsas bölmələr ekranın altındakı paneldədir: Ana səhifə, Oyunlar, PUBG UC, Delta Coin, Profil (`mountTabs`, `js/ui/layout.js`). Oyun açılanda panel gizlənir ki, idarə düymələrinə mane olmasın.

### Sifariş necə işləyir

Onlayn ödəniş yoxdur (ödəniş provayderi qoşulmayıb). Müştəri sifarişi təsdiqləyir → admin onu panelde görür, statusu **Təsdiqləndi** edir və ödəniş qaydasını müştərinin e-poçtuna yazır → ödənişdən sonra məhsulu (məs. açar) göndərib statusu **Tamamlandı** edir. Müştəri statusu və satıcının qeydini sifariş səhifəsində görür. Qiymət həmişə verilənlər bazasından götürülür.

### Admin təyin etmək

Admin hüququ yalnız Supabase SQL Editor-dan verilir (saytdan verilə bilməz):

```sql
insert into public.admins (user_id)
select id from auth.users where email = 'admin@example.com';
```

Sonra həmin hesabla saytda səhifəni yeniləyin; başlıqda **Admin** linki görünəcək.

## Arxitektura

| Hissə | Texnologiya |
|---|---|
| Frontend | HTML + CSS + ES modulları (`js/`), build addımı yoxdur; hash router |
| Dizayn | Archivo (öz serverimizdən, SIL OFL); qara, qızılı və fil sümüyü rəngli tokenlər `css/style.css`-də; 3D keçidlər Web Animations API ilə |
| API | Vercel Node funksiyaları: `api/auth/*`, `api/catalog.js`, `api/orders.js`, `api/profile.js`, `api/admin.js`, `api/rooms.js` |
| Oyun qaydaları | `js/engines/` — şahmat, nərd, domino, dəniz döyüşü və kompüter rəqibləri; brauzer və server eyni kodu işlədir |
| Fizika laboratoriyası | `js/games/anatomy/` — öz Verlet fizika mühərriki (`physics.js`), bədən və tarazlıq (`body.js`), zədə və həyati göstəricilər (`anatomy.js`), qan damcıları və ləkələr (`blood.js`), alətlər və səhnələr (`lab.js`, `scenes.js`); bunlar DOM-dan asılı deyil və Node testləri ilə yoxlanılır. Çəkiliş `render.js`, interfeys `game.js`; oyun yalnız açılanda yüklənir |
| Verilənlər bazası | Supabase: `profiles`, `products`, `orders`, `admins`, `game_rooms` (hamısında RLS) |
| Hosting | Vercel (Hobby) |

Təhlükəsizlik prinsipləri:

- Tokenlər yalnız `HttpOnly; Secure; SameSite=Strict` cookie-lərdədir, JSON-da qaytarılmır.
- Server yalnız `SUPABASE_URL` və `SUPABASE_ANON_KEY` istifadə edir; hər sorğu istifadəçinin öz tokeni ilə gedir və RLS / verilənlər bazası funksiyaları icazəni yoxlayır. Service-role açarı **istifadə olunmur**.
- Mağaza cədvəllərinə birbaşa yazmaq hüququ yoxdur: sifariş, ləğv, profil və admin əməliyyatları `SECURITY DEFINER` funksiyalarla gedir (`004_store.sql`).
- CSP: yalnız saytın öz skript, stil və şriftləri; inline skript və ya inline stil yoxdur. Frontend istifadəçi məlumatını yalnız `textContent` ilə göstərir.
- CSRF (Origin yoxlaması), sorğu ölçüsü limiti, rate limiting, sabit Azərbaycan dilli səhv mesajları.

## Bir cihazda iki nəfər

Dörd masa oyununun hamısını iki nəfər bir telefonda, planşetdə və ya kompüterdə növbə ilə oynaya bilər; hesab və internet otağı lazım deyil, vaxt limiti yoxdur. Yarımçıq oyun və oyunçu adları həmin brauzerdə saxlanılır.

- Şahmat və nərd: “Lövhə dönsün” yandırılanda lövhə hər gedişdən sonra növbəsi çatan oyunçuya tərəf çevrilir (telefon və planşetdə əvvəlcədən yanılı olur).
- Domino və dəniz döyüşü: növbə keçəndə ekranı pərdə örtür, növbəti oyunçu “Hazıram” basandan sonra yalnız öz tərəfini görür.

Kimə nə göstəriləcəyini `js/games/table/duo.js` həll edir (DOM-dan asılı deyil, `tests/duo.test.mjs` yoxlayır), oyunun gizli tərəfi olub-olmadığını isə `js/engines/registry.js` faylındakı `hidden(state)` deyir.

## Onlayn oyunlar

Şahmat, nərd, domino və dəniz döyüşü dostla onlayn oynanılır: oyunçu otaq yaradır, 6 simvollu kodu və ya dəvət linkini göndərir, dostu qoşulur. Brauzerlər hər 1.5–6 saniyədə bir dəyişikliyi soruşur (realtime xidməti və əlavə xərc yoxdur; səhifə gizli olanda sorğu dayanır).

Server hakimdir (`api/rooms.js`): hər gedişi `js/engines/` ilə yoxlayır, zəri və domino daşlarını kriptoqrafik təsadüfi ədədlə özü atır, hər oyunçuya yalnız öz görünüşünü göndərir (rəqibin domino daşları, bazar və rəqibin gəmiləri gizlidir). `game_rooms` cədvəlinə API hüququ yoxdur; funksiyalar yalnız `GAME_SERVER_SECRET` ilə işləyir. Bazada açarın özü yox, yalnız SHA-256 həşi `private.app_secrets` cədvəlində (API-yə açıq olmayan sxemdə) saxlanılır.

Rəqib 3 dəqiqə gediş etməsə, digər oyunçu qələbəni tələb edə bilər. Heç kimin qoşulmadığı otaqlar 2 gündən, bitmiş oyunlar 30 gündən sonra silinir.

### Açarı quraşdırmaq və ya dəyişmək

Hər Supabase layihəsi üçün ayrı açar (TEST → Preview, əsas → Production). Açarı heç yerə yapışdırmayın və commit etməyin:

```bash
node -e "process.stdout.write(require('crypto').randomBytes(36).toString('base64url'))" > game-secret.txt
node -e "const s=require('fs').readFileSync('game-secret.txt','utf8').trim();console.log(require('crypto').createHash('sha256').update(s).digest('hex'))"
vercel env add GAME_SERVER_SECRET production --sensitive < game-secret.txt
```

Çıxan həşi (64 simvol) həmin layihənin SQL Editor-unda yazın:

```sql
insert into private.app_secrets (name, value) values ('game_server', '<sha256 hex>')
on conflict (name) do update set value = excluded.value;
```

Sonra yenidən deploy edin və `game-secret.txt`-ni silin. Açar uyğun gəlməsə, onlayn oyunlar "müvəqqəti əlçatan deyil" deyir, Vercel loglarında `GAME_SERVER_SECRET mismatch` görünür; kompüterə qarşı oyun işləməyə davam edir.

## Mühit dəyişənləri

| Ad | Harada | Qeyd |
|---|---|---|
| `SUPABASE_URL` | Vercel (server) | Layihə URL-i, məs. `https://<ref>.supabase.co` |
| `SUPABASE_ANON_KEY` | Vercel (server) | Anon/publishable açar |
| `GAME_SERVER_SECRET` | Vercel (server), **Sensitive** | Onlayn oyunlar üçün gizli açar (yuxarıda: *Onlayn oyunlar*) |

Preview → TEST Supabase layihəsi, Production → əsas layihə.

## Verilənlər bazası

- `supabase/migrations/` — **Supabase GitHub inteqrasiyası `main`-ə hər push-da bu qovluqdakı yeni faylları Production-a tətbiq edir.** Rollback və ya test datası buraya qoyulmur (test bunu yoxlayır).
  - `001_create_profiles.sql`, `003_profiles_hardening_PROD.sql` — tətbiq olunub.
  - `004_store.sql` — mağaza: məhsullar, sifarişlər, adminlər, funksiyalar və öz 3 oyunumuz.
  - `005_game_rooms.sql` — onlayn otaqlar və şahmat, nərd, domino məhsulları.
  - `006_domino_variants_text.sql` — Domino-nun iki növü üçün kataloq mətni.
  - `007_human_anatomy_game.sql` — Human Anatomy AZE məhsulu (yalnız kataloq, sxem dəyişmir).
  - `010_nerd_variants_text.sql` — Nərd-in iki növü (uzun və qısa) üçün kataloq mətni.
  - `011_uc_prices_midasbuy.sql` — UC qiymətləri: Midasbuy (Azərbaycan) qiyməti + 20 %.
  - `012_delta_force.sql` — Delta Force Delta Coin: paketlər, sifarişlər və funksiyalar (UC-dən ayrı cədvəllər). Qiymətlər: Midasbuy (Azərbaycan) qiyməti + 25 %.
  - `013_sea_battle.sql` — Dəniz döyüşü: onlayn otaqlara və kataloqa əlavə olunur; digər masa oyunlarının mətnində bir cihazda iki nəfər rejimi.
  - `014_polite_catalog_text.sql` — oyunların kataloq mətni “siz” formasında (yalnız mətn).
- `supabase/rollbacks/` — rollback skriptləri (əl ilə).
- `supabase/preview/` — yalnız TEST layihəsi üçün (o cümlədən nümunə məhsullar).

## Testlər

```bash
npm test
```

Node.js 22+; əlavə paket yoxdur; Supabase saxtalaşdırılır. CI: `.github/workflows/test.yml`.

TEST bazasına qarşı təhlükəsizlik yoxlamaları (Production-da işləməkdən imtina edir):

```bash
SB_URL=https://<test-ref>.supabase.co SB_KEY=<test publishable key> node scripts/db-security-check.mjs
SB_URL=https://<test-ref>.supabase.co SB_KEY=<test publishable key> node scripts/store-security-check.mjs
BASE=http://localhost:3000 SB_URL=https://<test-ref>.supabase.co SB_KEY=<test publishable key> node scripts/rooms-check.mjs
```

`rooms-check.mjs` üç müvəqqəti hesabla hər oyunu onlayn oynayır və bazaya birbaşa hücum cəhdlərini yoxlayır; sonda test hesablarını silmək üçün SQL göstərir.

## Nərdin şəkilləri

Lövhələr, daşlar, zərlər və qab `img/nard/` qovluğundadır. Onları `scripts/nard-art/` çəkir: forma, material və işıq kodda hesablanır, kənardan şəkil götürülmür. Nəyisə dəyişəndən sonra (Edge və ya Chrome lazımdır):

```bash
node scripts/nard-art/render.mjs            # hamısı, bir neçə dəqiqə
node scripts/nard-art/render.mjs qoz taxta  # yalnız adı çəkilənlər
```

Ölçülər `js/games/table/nard-board.js` ilə eynidir: birini dəyişəndə o birini də dəyişin.

## Digər şəkillər: oyunlar, imza, PUBG Mobile

Nərddən başqa bütün 3D şəkilləri `scripts/art3d/` çəkir: əşya kodda modelləşdirilir, işığı videokart hesablayır. Süni intellekt generatoru və hazır model işlədilmir. Qaydalar və nümunələr: `scripts/art3d/README.md`.

```bash
node scripts/art3d/render.mjs battle-stage          # bir səhnənin bütün şəkilləri
node scripts/art3d/render.mjs battle-items tava     # yalnız adı çəkilən
node scripts/art3d/render.mjs chess --draft         # tez baxış üçün
```

- `img/signature.webp` girişdəki imzadır. Qələmin yolu `js/ui/signature.js`, animasiya `js/ui/intro.js` faylındadır: ana səhifədə hər açılışda, digər səhifələrdə hər vərəqdə bir dəfə göstərilir.
- `img/deniz/` dəniz döyüşünün lövhəsi, gəmiləri və işarələridir (`scenes/sea.mjs`, `scenes/sea-ships.mjs`), üz qabığını `scenes/sea-cover.mjs` çəkir. Lövhənin çərçivə ölçüsü `css/style.css` faylındakı `.sea-*` qaydaları ilə eynidir: birini dəyişəndə o birini də dəyişin.
- `img/pubg/` yalnız kataloqun PUBG Mobile bölməsində və `#/uc` səhifəsində işlənir (`js/ui/battle.js`). Modellər real əşyaların ölçülərinə görə qurulub; oyunun rəsmi təsvirləri və loqoları işlədilmir.
- `img/delta/` Delta Force bölməsinin şəkilləridir (`js/ui/delta.js`): örtük və sikkələr. Hər ikisi saytın sahibinin verdiyi şəkildir, `scripts/art3d/` onları çəkmir.
- `img/ronaldo/` ana səhifədəki azarkeş bölməsidir. Foto müəlliflik hüququ ilə qoruna bilər; tələb gəlsə, `js/views/home.js` faylından `ronaldoSection` çıxarılır.

## Axtarışda görünən səhifələr

Saytın bütün bölmələri `#/…` ünvanlıdır, ona görə axtarış sistemləri onları ayrıca səhifə kimi görmür. `pages/` qovluğundakı səhifələr (`/nerd-oyna`, `/domino-oyna`, `/sahmat-oyna`, `/deniz-doyusu-oyna`), `sitemap.xml` və `robots.txt` bunun üçündür. Onları əl ilə dəyişməyin, `scripts/pages/build.mjs` yazır; nərd, domino və dəniz döyüşü qaydaları birbaşa oyunun öz faylından götürülür:

```bash
node scripts/pages/build.mjs   # səhifələr, sitemap.xml, robots.txt
node scripts/pages/og.mjs      # link paylaşanda görünən şəkil: img/og.jpg
```

Yeni səhifə əlavə edəndə `vercel.json` faylına route, `js/ui/layout.js` faylında alt menyuya link yazılmalıdır (`tests/pages.test.mjs` yoxlayır). Saytın ünvanı dəyişsə, `scripts/pages/build.mjs` faylında `SITE` və `index.html` yenilənir.

## Yerli işə salmaq

Vercel CLI olmadan, TEST bazası ilə:

```bash
SUPABASE_URL=https://<test-ref>.supabase.co SUPABASE_ANON_KEY=<test key> npm run dev:local
```

Onlayn oyunlar üçün `GAME_SERVER_SECRET=<TEST açarı>` da əlavə edin.

Sonra http://localhost:3000 açın.

## Deploy

Git vasitəsilə avtomatikdir: hər branch üçün Preview, `main` üçün Production. `main`-ə birbaşa push etməyin — dəyişikliklər Pull Request ilə gəlməlidir. Verilənlər bazası dəyişikliyi olan buraxılışda əvvəl migrasiyanı TEST-də yoxlayın.
