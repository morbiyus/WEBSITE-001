# VAZEDGAME

Qara-sarı premium oyun platforması və rəqəmsal oyun mağazası: pulsuz brauzer oyunları, məhsul kataloqu, sifariş sistemi, istifadəçi profili və admin paneli.

- Canlı sayt: https://vazedgame.vercel.app
- Təklif və şikayət: vasifmikayilov00@gmail.com

## Nə var

| Bölmə | Ünvan | Qısaca |
|---|---|---|
| Ana səhifə | `#/` | Şüar, mağazadakı yeni məhsullar, pulsuz oyunlar, sifariş addımları |
| Kataloq | `#/katalog` | Növ, platforma və axtarış süzgəcləri; kartlarda üz qabığı, platforma, region, qiymət, mövcudluq |
| Məhsul | `#/mehsul/<slug>` | Təfərrüatlar və sifariş forması |
| Sifariş | `#/sifaris/<id>` | Status xətti, məbləğ, qeydlər, gözləmədə olan sifarişi ləğv etmək |
| Profil | `#/profil` | Sifariş tarixçəsi, hesab məlumatları, istifadəçi adını dəyişmək |
| Pulsuz oyunlar | `#/oyunlar`, `#/oyna/<slug>` | Snake, Klikləyici, Yaddaş (rekordlar brauzerdə saxlanılır) |
| Admin | `#/admin` | Sifarişlərin statusu və satıcı qeydi; məhsul əlavə etmək və redaktə |
| Məlumat | `#/nece-isleyir`, `#/mexfilik` | Sifariş qaydası, məxfilik |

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
| Dizayn | Archivo (öz serverimizdən, SIL OFL), qara/sarı tokenlər `css/style.css`-də |
| API | Vercel Node funksiyaları: `api/auth/*`, `api/catalog.js`, `api/orders.js`, `api/profile.js`, `api/admin.js` |
| Verilənlər bazası | Supabase: `profiles`, `products`, `orders`, `admins` (hamısında RLS) |
| Hosting | Vercel (Hobby) |

Təhlükəsizlik prinsipləri:

- Tokenlər yalnız `HttpOnly; Secure; SameSite=Strict` cookie-lərdədir, JSON-da qaytarılmır.
- Server yalnız `SUPABASE_URL` və `SUPABASE_ANON_KEY` istifadə edir; hər sorğu istifadəçinin öz tokeni ilə gedir və RLS / verilənlər bazası funksiyaları icazəni yoxlayır. Service-role açarı **istifadə olunmur**.
- Mağaza cədvəllərinə birbaşa yazmaq hüququ yoxdur: sifariş, ləğv, profil və admin əməliyyatları `SECURITY DEFINER` funksiyalarla gedir (`004_store.sql`).
- CSP: yalnız saytın öz skript, stil və şriftləri; inline skript və ya inline stil yoxdur. Frontend istifadəçi məlumatını yalnız `textContent` ilə göstərir.
- CSRF (Origin yoxlaması), sorğu ölçüsü limiti, rate limiting, sabit Azərbaycan dilli səhv mesajları.

## Mühit dəyişənləri

| Ad | Harada | Qeyd |
|---|---|---|
| `SUPABASE_URL` | Vercel (server) | Layihə URL-i, məs. `https://<ref>.supabase.co` |
| `SUPABASE_ANON_KEY` | Vercel (server) | Anon/publishable açar |

Preview → TEST Supabase layihəsi, Production → əsas layihə.

## Verilənlər bazası

- `supabase/migrations/` — **Supabase GitHub inteqrasiyası `main`-ə hər push-da bu qovluqdakı yeni faylları Production-a tətbiq edir.** Rollback və ya test datası buraya qoyulmur (test bunu yoxlayır).
  - `001_create_profiles.sql`, `003_profiles_hardening_PROD.sql` — tətbiq olunub.
  - `004_store.sql` — mağaza: məhsullar, sifarişlər, adminlər, funksiyalar və öz 3 oyunumuz.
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
```

## Yerli işə salmaq

Vercel CLI olmadan, TEST bazası ilə:

```bash
SUPABASE_URL=https://<test-ref>.supabase.co SUPABASE_ANON_KEY=<test key> npm run dev:local
```

Sonra http://localhost:3000 açın.

## Deploy

Git vasitəsilə avtomatikdir: hər branch üçün Preview, `main` üçün Production. `main`-ə birbaşa push etməyin — dəyişikliklər Pull Request ilə gəlməlidir. Verilənlər bazası dəyişikliyi olan buraxılışda əvvəl migrasiyanı TEST-də yoxlayın.
