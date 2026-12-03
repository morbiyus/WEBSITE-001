// VAZEDGAME — display formatting (Azerbaijani).

/** 49.9 → "49,90 ₼", 1250 → "1 250,00 ₼"; 0 → "Pulsuz". Fixed format: browser locale data for az varies. */
export function formatPrice(amount, { free = 'Pulsuz' } = {}) {
  const n = Number(amount) || 0;
  if (n === 0 && free) return free;
  const [int, frac] = Math.abs(n).toFixed(2).split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
  return `${n < 0 ? '-' : ''}${grouped},${frac}\u00a0₼`;
}

const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avqust', 'sentyabr', 'oktyabr', 'noyabr', 'dekabr'];

/** ISO date → "3 dekabr 2026" (fixed names: browser locale data for az varies). */
export function formatDate(iso) {
  const d = iso ? new Date(iso) : null;
  if (!d || Number.isNaN(d.getTime())) return '—';
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatDateTime(iso) {
  const d = iso ? new Date(iso) : null;
  if (!d || Number.isNaN(d.getTime())) return '—';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${formatDate(iso)}, ${hh}:${mm}`;
}

export const ORDER_STATUS = {
  pending: { label: 'Gözləmədə', next: 'Satıcı sifarişinizi yoxlayır. Təsdiqdən sonra ödəniş qaydası e-poçtunuza göndəriləcək.' },
  confirmed: { label: 'Təsdiqləndi', next: 'Sifariş təsdiqləndi. Ödəniş və çatdırılma təlimatı üçün e-poçtunuzu yoxlayın.' },
  completed: { label: 'Tamamlandı', next: 'Sifariş tamamlandı. Məhsul e-poçtunuza göndərilib.' },
  cancelled: { label: 'Ləğv edildi', next: 'Bu sifariş ləğv edilib. İstəsəniz, kataloqdan yenisini verə bilərsiniz.' },
};

export const AVAILABILITY = {
  available: 'Mövcuddur',
  preorder: 'Ön sifariş',
  out_of_stock: 'Stokda yoxdur',
};

export function orderNumber(no) {
  return `#${no}`;
}

/** "Polad Şəhər" → "polad-seher" (for new product slugs in the admin form). */
export function slugify(text) {
  const map = { ə: 'e', ı: 'i', ö: 'o', ü: 'u', ğ: 'g', ş: 's', ç: 'c', İ: 'i' };
  return String(text || '')
    .toLowerCase()
    .replace(/[əıöüğşçİ]/g, (c) => map[c] || c)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
}
