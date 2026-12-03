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
      pageHead('Sifariş necə işləyir', 'VAZEDGAME-də kart məlumatı tələb olunmur: sifarişi verirsən, satıcı təsdiqləyir, ödəniş və çatdırılma e-poçtla razılaşdırılır.'),
      prose(
        h('ol', { class: 'steps steps-vertical' },
          h('li', { class: 'step' }, h('h3', null, 'Məhsulu seç'), h('p', null, 'Kataloqda hər məhsulun platforması, regionu, qiyməti və mövcudluğu göstərilir. Region açarın harada aktivləşdiriləcəyini bildirir: sifarişdən əvvəl öz hesabının regionunu yoxla.')),
          h('li', { class: 'step' }, h('h3', null, 'Sifarişi təsdiqlə'), h('p', null, 'Hesabına daxil ol, istəsən satıcıya qeyd yaz və sifarişi təsdiqlə. Sifariş dərhal profilində görünür.')),
          h('li', { class: 'step' }, h('h3', null, 'Ödəniş və çatdırılma'), h('p', null, 'Satıcı sifarişi təsdiqləyəndə ödəniş qaydasını qeydiyyatda göstərdiyin e-poçta göndərir. Ödənişdən sonra rəqəmsal məhsul (məsələn, aktivləşdirmə açarı) həmin e-poçta göndərilir və sifariş tamamlanır.'))),
        h('h2', null, 'Sifariş statusları'),
        h('dl', { class: 'status-list' }, Object.entries(ORDER_STATUS).map(([key, s]) => h('div', null, h('dt', null, statusBadge(key)), h('dd', null, s.next)))),
        h('h2', null, 'Ləğv etmək'),
        h('p', null, 'Sifariş "Gözləmədə" olduğu müddətdə onu sifariş səhifəsindən özün ləğv edə bilərsən. Təsdiqlənmiş sifariş üçün bizə yaz.'),
        h('h2', null, 'Sualın var?'),
        h('p', null, 'Sifariş nömrəsini qeyd edərək yaz: ', h('a', { href: `mailto:${CONTACT}` }, CONTACT), '.'))),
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
          h('li', null, 'Hesab: e-poçt ünvanı, istifadəçi adı və istəsən görünən ad.'),
          h('li', null, 'Şifrə: yalnız şifrələnmiş (heşlənmiş) formada autentifikasiya xidmətində saxlanılır. Biz şifrəni görmürük.'),
          h('li', null, 'Sifarişlər: məhsul, qiymət, status, tarix və sifarişə yazdığın qeyd.')),
        h('h2', null, 'Nə üçün istifadə edirik'),
        h('p', null, 'Hesabına daxil olmağın, sifarişlərin emalı, ödəniş və çatdırılma barədə səninlə e-poçtla əlaqə üçün. Məlumatlarını satmırıq və reklam üçün istifadə etmirik.'),
        h('h2', null, 'Cookie-lər'),
        h('p', null, 'Yalnız giriş sessiyası üçün iki texniki cookie istifadə olunur. Onlar JavaScript tərəfindən oxuna bilmir və yalnız bu saytın serverinə göndərilir. Reklam və izləmə cookie-si yoxdur. Səhifə baxışlarının anonim statistikası üçün Vercel Web Analytics istifadə olunur, o cookie yazmır.'),
        h('h2', null, 'Oyun rekordları'),
        h('p', null, 'Pulsuz oyunlardakı rekordların yalnız sənin brauzerində saxlanılır və serverə göndərilmir.'),
        h('h2', null, 'Ödəniş məlumatı'),
        h('p', null, 'Sayt kart və ya bank məlumatı toplamır.'),
        h('h2', null, 'Xidmət təminatçıları'),
        h('p', null, 'Sayt Vercel-də yerləşir. Hesablar və sifarişlər Supabase verilənlər bazasında saxlanılır.'),
        h('h2', null, 'Hesabın silinməsi'),
        h('p', null, 'Hesabını və məlumatlarını silmək üçün qeydiyyatdakı e-poçtdan yaz: ', h('a', { href: `mailto:${CONTACT}` }, CONTACT), '.'))),
  };
}
