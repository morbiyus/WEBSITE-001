// VAZEDGAME — the pages search engines can find.
//
// The app lives behind one address (#/ routes), so a search engine sees only
// the home page. These plain pages have addresses of their own: each explains
// one game (with the very rules the game shows) and leads into it. They need
// no JavaScript.
//
//   node scripts/pages/build.mjs     writes pages/*.html, sitemap.xml, robots.txt
//
// tests/pages.test.mjs fails when the written files are out of date.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { EAGLE_PATH, EAGLE_VIEWBOX } from '../../js/lib/dom.js';
import { RULES as NARD } from '../../js/games/table/nard-board.js';
import { RULES as DOMINO } from '../../js/games/table/domino-board.js';
import { RULES as SEA } from '../../js/games/table/sea-board.js';

export const SITE = 'https://vazedgame.vercel.app';

const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const p = (t) => `<p>${esc(t)}</p>`;
const ol = (items) => `<ol class="rules-list">\n${items.map((t) => `          <li>${esc(t)}</li>`).join('\n')}\n        </ol>`;
const section = (title, ...body) => `        <h2>${esc(title)}</h2>\n        ${body.join('\n        ')}`;

const WITH = 'Kompüterə qarşı qeydiyyatsız oynayın: Asan, Orta və Çətin səviyyə var. Bir telefonda, planşetdə və ya kompüterdə iki nəfər növbə ilə də oynamaq olar, buna da hesab lazım deyil. Dostunuzla onlayn oynamaq üçün hesabınıza daxil olun, otaq yaradın və kodu və ya linki ona göndərin: o qoşulan kimi oyun başlayır.';

export const PAGES = [
  {
    slug: 'nerd-oyna', name: 'Nərd', game: 'nerd',
    title: 'Nərd oyna: uzun və qısa nərd, pulsuz | VAZEDGAME',
    description: 'Uzun və qısa nərdi brauzerdə pulsuz oynayın: kompüterə qarşı və ya dostunuzla onlayn. Yükləmə yoxdur. Qaydalar Azərbaycan dilində.',
    h1: 'Nərd oynayın: uzun və qısa',
    lead: 'Brauzerdə açılan pulsuz nərd: zəri qabda özünüz silkələyib atırsınız, daşı seçib yerinə qoyursunuz. Yükləmə və qeydiyyat tələb olunmur.',
    alt: 'Qoz ağacından nərd lövhəsi, dəri zər qabı, iki zər və daşlar',
    body: [
      section('Kiminlə oynamaq olar', p(WITH)),
      section('Uzun nərd və qısa nərdin fərqi', p('Uzun nərddə bütün daşlar bir nöqtədən, “baş”dan başlayır, hər iki tərəf eyni istiqamətdə gedir və daş vurmaq yoxdur. Qısa nərddə daşlar lövhəyə əvvəlcədən düzülür, tərəflər bir-birinə qarşı gedir və rəqibin tək daşını vurmaq olar.')),
      section('Uzun nərdin qaydaları', ol(NARD.uzun)),
      section('Qısa nərdin qaydaları', ol(NARD.qisa)),
    ],
  },
  {
    slug: 'domino-oyna', name: 'Domino', game: 'domino',
    title: 'Domino oyna: 101 və Telefon, pulsuz | VAZEDGAME',
    description: 'Dominonu brauzerdə pulsuz oynayın: 101 və Telefon növləri, kompüterə qarşı və ya dostunuzla onlayn. Yükləmə yoxdur, qaydalar Azərbaycan dilində.',
    h1: 'Domino oynayın: 101 və Telefon',
    lead: 'Brauzerdə açılan pulsuz domino. İki növdən birini seçin, uyğun daşı masaya qoyun, daş yoxdursa, bazardan özünüz götürün.',
    alt: 'Parlaq taxta masada ard-arda düzülmüş sümük rəngli domino daşları',
    body: [
      section('Kiminlə oynamaq olar', p(WITH)),
      section('101 və Telefonun fərqi', p('101-də xal cərimədir: raundu uduzan əlində qalan xalları yazır və 101-ə çatan oyunu uduzur. Telefonda xal qazancdır: açıq ucların cəmi 5-ə bölünəndə xal yazılır və 365-ə birinci çatan qalib gəlir.')),
      section('101 dominosunun qaydaları', ol(DOMINO[101])),
      section('Telefon dominosunun qaydaları', ol(DOMINO.telefon)),
    ],
  },
  {
    slug: 'sahmat-oyna', name: 'Şahmat', game: 'sahmat',
    title: 'Şahmat oyna: kompüterə qarşı və onlayn, pulsuz | VAZEDGAME',
    description: 'Şahmatı brauzerdə pulsuz oynayın: üç çətinlik səviyyəli kompüterə qarşı və ya dostunuzla onlayn. Yükləmə yoxdur, qaydalar Azərbaycan dilində.',
    h1: 'Şahmat oynayın',
    lead: 'Brauzerdə açılan pulsuz şahmat: fiquru seçirsiniz, gedə biləcəyi xanalar işıqlanır. Yeni öyrənən üçün də rahatdır.',
    alt: 'Taxta şahmat lövhəsində ağ şah və qara at',
    body: [
      section('Kiminlə oynamaq olar', p(WITH)),
      section('Fiqurlar necə gedir', ol([
        'Piyada bir xana irəli gedir, ilk gedişində iki xana da gedə bilər. Rəqibin fiqurunu isə bir xana çəpinə vurur.',
        'At “Г” hərfi kimi gedir: iki xana düz, bir xana yana. Başqa fiqurların üstündən keçən tək fiqurdur.',
        'Fil istənilən qədər çəpinə, top istənilən qədər düzünə gedir.',
        'Vəzir həm düzünə, həm də çəpinə istənilən qədər gedir.',
        'Şah hər istiqamətə bir xana gedir. Hücum altında olan xanaya keçə bilməz.',
      ])),
      section('Xüsusi gedişlər', ol([
        'Rokirovka: şah iki xana topa tərəf gedir, top onun o biri yanına keçir. Şah və həmin top əvvəl tərpənməməli, aralarında fiqur olmamalıdır. Şah hücum altında olanda və ya hücum altındakı xanadan keçəndə rokirovka etmək olmaz.',
        'Keçərkən vurma: rəqibin piyadası iki xana gedib sizin piyadanızın yanında dayanıbsa, dərhal növbəti gedişdə onu bir xana getmiş kimi vura bilərsiniz.',
        'Piyada axırıncı cərgəyə çatanda vəzir, top, fil və ya at olur: hansını istədiyinizi özünüz seçirsiniz.',
      ])),
      section('Oyun necə bitir', ol([
        'Mat: şah hücum altındadır və xilas yolu yoxdur. Mat edən qalibdir.',
        'Pat: şah hücum altında deyil, amma heç bir gediş də yoxdur. Oyun heç-heçə bitir.',
        'Eyni mövqe üç dəfə təkrarlananda, 50 gediş ərzində nə vurma, nə də piyada gedişi olanda və mat üçün fiqur çatmayanda da oyun heç-heçədir.',
      ])),
    ],
  },
  {
    slug: 'deniz-doyusu-oyna', name: 'Dəniz döyüşü', game: 'deniz-doyusu',
    title: 'Dəniz döyüşü oyna (Sea Battle), pulsuz | VAZEDGAME',
    description: 'Dəniz döyüşünü (Sea Battle) brauzerdə pulsuz oynayın: gəmilərinizi gizlədin, rəqibinkini tapın. Kompüterə qarşı, bir cihazda iki nəfər və ya onlayn.',
    h1: 'Dəniz döyüşü oynayın',
    lead: 'Məktəb dəftərindən tanış oyun brauzerdə: gəmilərinizi xanalarda gizlədin, sonra rəqibin gəmilərini vuraraq tapın. Yükləmə tələb olunmur.',
    alt: 'Mis xətli dənizdə üstünə qırmızı işarələr sancılmış döyüş gəmisi',
    body: [
      section('Kiminlə oynamaq olar', p(WITH)),
      section('Bir cihazda iki nəfər necə oynayır', p('Gəmilər gizli olmalıdır, ona görə hər növbədən sonra ekran pərdə ilə bağlanır və növbəsi olan oyunçunun adını göstərir. O, cihazı götürüb “Hazıram” düyməsini basanda yalnız öz dənizini və rəqibə atdığı atəşləri görür.')),
      section('Dəniz döyüşünün qaydaları', ol(SEA)),
      section('Gəmiləri necə tapmaq olar', ol([
        'Əvvəlcə böyük gəmiləri axtarın: xanaları üç-üç buraxıb çəpinə atsanız, linkor mütləq rast gələcək.',
        'Gəmiyə dəydinizsə, onun düz davamını yoxlayın: gəmilər heç vaxt əyilmir.',
        'Batmış gəminin ətrafına atmayın: gəmilər bir-birinə toxunmur.',
        'Öz gəmilərinizi düzəndə hamısını bir küncə yığmayın, katerləri isə açıq dənizdə tək-tək gizlədin.',
      ])),
    ],
  },
];

const eagle = `<svg class="brand-mark" viewBox="${EAGLE_VIEWBOX}" aria-hidden="true" focusable="false"><path class="eagle-body" fill-rule="evenodd" d="${EAGLE_PATH}"/></svg>`;
const brand = `<a class="brand" href="/" aria-label="VAZEDGAME ana səhifə">${eagle}<span class="brand-word">VAZEDGAME</span></a>`;

export function pageHtml(page) {
  const url = `${SITE}/${page.slug}`;
  const image = `/img/covers/${page.game}.jpg`;
  const others = PAGES.filter((x) => x !== page);
  return `<!DOCTYPE html>
<html lang="az">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(page.title)}</title>
  <meta name="description" content="${esc(page.description)}">
  <link rel="canonical" href="${url}">
  <meta name="theme-color" content="#04050C">
  <meta name="color-scheme" content="dark">
  <meta property="og:title" content="${esc(page.h1)}">
  <meta property="og:description" content="${esc(page.description)}">
  <meta property="og:type" content="website">
  <meta property="og:locale" content="az_AZ">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${SITE}/img/og.jpg">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" type="image/svg+xml" href="/favicon.svg">
  <link rel="preload" href="/fonts/archivo-latin-standard-normal.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="/fonts/archivo-latin-ext-standard-normal.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="/css/style.css">
  <script src="/_vercel/insights/script.js" defer></script>
</head>
<body>
  <div class="ambience" aria-hidden="true"><div class="amb-nebula"></div><div class="amb-vignette"></div></div>
  <a class="skip-link" href="#app">Əsas məzmuna keç</a>
  <header class="site-header">
    <div class="header-inner container">
      ${brand}
      <a class="btn btn-ghost btn-small guide-all" href="/#/oyunlar">Bütün oyunlar</a>
    </div>
  </header>
  <main id="app" tabindex="-1">
    <article class="guide container">
      <header class="guide-head">
        <div>
          <h1>${esc(page.h1)}</h1>
          <p class="lead">${esc(page.lead)}</p>
          <a class="btn btn-primary btn-large" href="/#/oyna/${page.game}">${esc(page.name)} oyna</a>
        </div>
        <img class="guide-cover" src="${image}" width="720" height="960" alt="${esc(page.alt)}">
      </header>
      <div class="prose">
${page.body.join('\n')}
        <p class="guide-play"><a class="btn btn-primary btn-large" href="/#/oyna/${page.game}">${esc(page.name)} oyna</a></p>
      </div>
    </article>
  </main>
  <footer class="site-footer">
    <div class="footer-inner container">
      <div class="footer-brand">
        ${brand}
        <p>Oyunlar, rəqəmsal məhsullar və sifarişlər bir yerdə.</p>
      </div>
      <nav class="footer-nav" aria-label="Alt menyu">
${others.map((x) => `        <a href="/${x.slug}">${esc(x.name)} oyna</a>`).join('\n')}
        <a href="/#/oyunlar">Pulsuz oyunlar</a>
        <a href="/#/mexfilik">Məxfilik</a>
      </nav>
      <p class="footer-legal">© VAZEDGAME</p>
    </div>
  </footer>
</body>
</html>
`;
}

export const sitemap = () => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${['', ...PAGES.map((x) => x.slug)].map((s) => `  <url><loc>${SITE}/${s}</loc></url>`).join('\n')}
</urlset>
`;
export const robots = () => `User-agent: *
Disallow: /api/

Sitemap: ${SITE}/sitemap.xml
`;

/** Every file this script writes, by its path in the repository. */
export const files = () => [
  ...PAGES.map((x) => [`pages/${x.slug}.html`, pageHtml(x)]),
  ['sitemap.xml', sitemap()],
  ['robots.txt', robots()],
];

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = new URL('../../', import.meta.url);
  mkdirSync(new URL('pages/', root), { recursive: true });
  for (const [path, text] of files()) writeFileSync(new URL(path, root), text);
  console.log(files().map(([path, text]) => `${path} ${text.length}`).join('\n'));
}
