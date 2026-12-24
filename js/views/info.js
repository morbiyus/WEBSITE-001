import { h } from '../lib/dom.js';
import { ORDER_STATUS } from '../lib/format.js';
import { statusBadge, pageHead } from '../ui/components.js';

const CONTACT = 'vasifmikayilov00@gmail.com';

function prose(...children) {
  return h('div', { class: 'prose container' }, children);
}

export async function howItWorksView() {
  return {
    title: 'Sifariş necə işləyir',
    node: h('div', { class: 'page-info' },
      pageHead('Sifariş necə işləyir', 'VAZEDGAME-də kart məlumatı tələb olunmur: sifarişi verirsiniz, satıcı təsdiqləyir, ödəniş və çatdırılma e-poçtla razılaşdırılır.'),
      prose(
        h('ol', { class: 'steps steps-vertical' },
          h('li', { class: 'step' }, h('h3', null, 'Məhsulu seçin'), h('p', null, 'Kataloqda hər məhsulun platforması, regionu, qiyməti və mövcudluğu göstərilir. Region açarın harada aktivləşdiriləcəyini bildirir: sifarişdən əvvəl öz hesabınızın regionunu yoxlayın.')),
          h('li', { class: 'step' }, h('h3', null, 'Sifarişi təsdiqləyin'), h('p', null, 'Hesabınıza daxil olun, istəsəniz, satıcıya qeyd yazın və sifarişi təsdiqləyin. Sifariş dərhal profilinizdə görünür.')),
          h('li', { class: 'step' }, h('h3', null, 'Ödəniş və çatdırılma'), h('p', null, 'Satıcı sifarişi təsdiqləyəndə ödəniş qaydasını qeydiyyatda göstərdiyiniz e-poçta göndərir. Ödənişdən sonra rəqəmsal məhsul (məsələn, aktivləşdirmə açarı) həmin e-poçta göndərilir və sifariş tamamlanır.'))),
        h('h2', null, 'Sifariş statusları'),
        h('dl', { class: 'status-list' }, Object.entries(ORDER_STATUS).map(([key, s]) => h('div', null, h('dt', null, statusBadge(key)), h('dd', null, s.next)))),
        h('h2', null, 'Ləğv etmək'),
        h('p', null, 'Sifariş "Gözləmədə" olduğu müddətdə onu sifariş səhifəsindən özünüz ləğv edə bilərsiniz. Təsdiqlənmiş sifariş üçün bizə yazın.'),
        h('h2', null, 'Sualınız var?'),
        h('p', null, 'Sifariş nömrəsini qeyd edərək yazın: ', h('a', { href: `mailto:${CONTACT}` }, CONTACT), '.'))),
  };
}

export async function privacyView() {
  return {
    title: 'Məxfilik',
    node: h('div', { class: 'page-info' },
      pageHead('Məxfilik', 'Hansı məlumatları saxladığımızı və nə üçün istifadə etdiyimizi sadə dildə izah edirik.'),
      prose(
        h('h2', null, 'Saxladığımız məlumatlar'),
        h('ul', null,
          h('li', null, 'Hesab: e-poçt ünvanı, istifadəçi adı və istəsəniz, görünən ad.'),
          h('li', null, 'Şifrə: yalnız şifrələnmiş (heşlənmiş) formada autentifikasiya xidmətində saxlanılır. Biz şifrəni görmürük.'),
          h('li', null, 'Sifarişlər: məhsul, qiymət, status, tarix və sifarişə yazdığınız qeyd.')),
        h('h2', null, 'Nə üçün istifadə edirik'),
        h('p', null, 'Hesabınıza daxil olmağınız, sifarişlərin emalı, ödəniş və çatdırılma barədə sizinlə e-poçtla əlaqə üçün. Məlumatlarınızı satmırıq və reklam üçün istifadə etmirik.'),
        h('h2', null, 'Cookie-lər'),
        h('p', null, 'Yalnız giriş sessiyası üçün iki texniki cookie istifadə olunur. Onlar JavaScript tərəfindən oxuna bilmir və yalnız bu saytın serverinə göndərilir. Reklam və izləmə cookie-si yoxdur. Səhifə baxışlarının anonim statistikası üçün Vercel Web Analytics istifadə olunur, o cookie yazmır.'),
        h('h2', null, 'Oyun rekordları'),
        h('p', null, 'Pulsuz oyunlardakı rekordlarınız yalnız sizin brauzerinizdə saxlanılır və serverə göndərilmir.'),
        h('h2', null, 'Ödəniş məlumatı'),
        h('p', null, 'Sayt kart və ya bank məlumatı toplamır.'),
        h('h2', null, 'Xidmət təminatçıları'),
        h('p', null, 'Sayt Vercel-də yerləşir. Hesablar və sifarişlər Supabase verilənlər bazasında saxlanılır.'),
        h('h2', null, 'Hesabın silinməsi'),
        h('p', null, 'Hesabınızı və məlumatlarınızı silmək üçün qeydiyyatdakı e-poçtdan yazın: ', h('a', { href: `mailto:${CONTACT}` }, CONTACT), '.'))),
  };
}
