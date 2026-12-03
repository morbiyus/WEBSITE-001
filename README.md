# VAZEDGAME

Veb-əsaslı oyun platforması: qara-sarı dizayn, Supabase ilə qeydiyyat və daxil olma, Snake oyunu.

- Canlı sayt: https://vazedgame.vercel.app
- Təklif və şikayət: vasifmikayilov00@gmail.com

## Xüsusiyyətlər

- Qeydiyyat: istifadəçi adı (3–30 simvol, hərf/rəqəm/`_`, böyük-kiçik hərfdən asılı olmayaraq unikal), e-poçt, şifrə (6–72 simvol)
- Daxil olma, səhifə yenilənəndə sessiyanın bərpası, çıxış (sessiya Supabase-də də ləğv olunur)
- Profil səhifəsi
- Oyun kataloqu: Snake (oynanılır), Klikləyici və Yaddaş (tezliklə)

## Arxitektura

| Hissə | Texnologiya |
|---|---|
| Frontend | Vanilla HTML/CSS/JS (`index.html`, `js/app.js`, `css/style.css`) |
| API | Vercel Node funksiyaları: `api/auth/{register,login,session,logout}.js`, ortaq kod `api/_lib/` |
| Auth və verilənlər bazası | Supabase Auth + `public.profiles` cədvəli (RLS aktiv) |
| Hosting | Vercel (Hobby) |

Təhlükəsizlik prinsipləri:

- Tokenlər yalnız `HttpOnly; Secure; SameSite=Strict` cookie-lərdə saxlanılır, JSON cavablarında heç vaxt qaytarılmır.
- Server yalnız `SUPABASE_URL` və `SUPABASE_ANON_KEY` istifadə edir; profil istifadəçinin öz tokeni ilə oxunur, RLS yalnız öz sətrini göstərir. Service-role açarı kodda **istifadə olunmur**.
- State dəyişdirən sorğularda Origin yoxlaması (CSRF), JSON tələbi, sorğu ölçüsü limiti, rate limiting.
- Bütün səhv mesajları sabit və Azərbaycan dilindədir; Supabase-in xam cavabları və tokenlər loglanmır.

## Mühit dəyişənləri

| Ad | Harada | Qeyd |
|---|---|---|
| `SUPABASE_URL` | Vercel (server) | Layihə URL-i, məs. `https://<ref>.supabase.co` |
| `SUPABASE_ANON_KEY` | Vercel (server) | Anon/publishable açar |

Preview və Production ayrı Supabase layihələrinə işarə etməlidir (Preview → TEST layihəsi).

## Verilənlər bazası

- `supabase/migrations/001_create_profiles.sql` — Production-da artıq tətbiq olunub (cədvəl, unikal index, RLS, signup trigger).
- `supabase/migrations/003_profiles_hardening_PROD.sql` — Production-da tətbiq olunub (2026-12-03): minimal hüquqlar, constraint-lər, `updated_at` trigger, signup trigger validasiyası.
- `supabase/rollbacks/` — rollback skriptləri. **`supabase/migrations/`-a qoymayın**: Supabase GitHub inteqrasiyası `main`-ə hər push-da o qovluqdakı faylları Production-a tətbiq edir.
- `supabase/preview/` — yalnız TEST layihəsi üçün skriptlər.
- `scripts/db-security-check.mjs` — TEST bazasında RLS/hüquq yoxlaması (Production-da işləməkdən imtina edir).

## Testlər

```bash
npm test
```

Node.js 22+ tələb olunur, əlavə paket yükləmək lazım deyil. Testlər Supabase-ə qoşulmur (`fetch` saxtalaşdırılır). CI: `.github/workflows/test.yml`.

## Yerli işə salmaq

```bash
vercel dev
```

## Deploy

Deploy Git vasitəsilə avtomatikdir: hər branch üçün Preview, `main` üçün Production. `main`-ə birbaşa push etməyin — dəyişikliklər Pull Request ilə gəlməlidir.
