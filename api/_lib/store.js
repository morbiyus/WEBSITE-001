/**
 * VAZEDGAME — shared helpers for the store API (catalog, orders, profile, admin).
 *
 * Every request that acts for a user sends that user's own access token to
 * Supabase, so Row Level Security and the database functions decide what is
 * allowed. Prices, owners and statuses are never taken from the browser.
 */

import { HttpError, MESSAGES } from './http.js';
import { readSessionTokens } from './cookies.js';

export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const AVAILABILITY = ['available', 'preorder', 'out_of_stock'];
export const ORDER_STATUSES = ['pending', 'confirmed', 'completed', 'cancelled'];
export const KINDS = ['browser', 'digital'];

/**
 * The games with ID top-ups. Each has its own tables and database functions
 * (uc_* from migration 008, delta_* from 012) that take and return the same
 * things, so one code path serves them all. `uc` in packages and items is the
 * amount of the game's currency, `pubgId` the player's ID in the game.
 */
export const TOPUP_GAMES = {
  'pubg-mobile': {
    db: 'uc', idColumn: 'pubg_id', invalidId: 'INVALID_PUBG_ID',
    name: 'PUBG Mobile', unit: 'UC', idLabel: 'PUBG Mobile ID', adminTab: 'uc',
  },
  'delta-force': {
    db: 'delta', idColumn: 'player_id', invalidId: 'INVALID_DELTA_ID',
    name: 'Delta Force', unit: 'Delta Coin', idLabel: 'Delta Force ID', adminTab: 'delta',
  },
};

/** The game a request names; without a name it is PUBG Mobile. */
export function topupGame(slug) {
  if (slug === undefined || slug === null) return TOPUP_GAMES['pubg-mobile'];
  if (typeof slug !== 'string' || !Object.hasOwn(TOPUP_GAMES, slug)) throw storeError('INVALID_REQUEST');
  return TOPUP_GAMES[slug];
}

/** Fixed, user-facing messages for the codes the database functions raise. */
export const STORE_ERRORS = {
  NOT_AUTHENTICATED: [401, 'Davam etmək üçün daxil olun.'],
  SESSION_EXPIRED: [401, 'Sessiyanın müddəti bitib. Zəhmət olmasa, yenidən daxil olun.'],
  FORBIDDEN: [403, 'Bu bölməyə giriş icazəniz yoxdur.'],
  PRODUCT_NOT_FOUND: [404, 'Məhsul tapılmadı.'],
  PRODUCT_UNAVAILABLE: [409, 'Bu məhsul hazırda stokda yoxdur.'],
  TOO_MANY_PENDING: [409, 'Gözləmədə 5 sifarişiniz var. Yeni sifariş üçün onların təsdiqini gözləyin və ya birini ləğv edin.'],
  NOTE_TOO_LONG: [400, 'Qeyd ən çox 500 simvol ola bilər.'],
  ORDER_NOT_FOUND: [404, 'Sifariş tapılmadı.'],
  ORDER_NOT_CANCELLABLE: [409, 'Bu sifariş artıq emal olunur və ləğv edilə bilməz.'],
  INVALID_USERNAME: [400, 'İstifadəçi adı 3-30 simvol, hərf/rəqəm/_ olmalıdır.'],
  INVALID_DISPLAY_NAME: [400, 'Ad ən çox 60 simvol ola bilər.'],
  USERNAME_TAKEN: [409, 'Bu istifadəçi adı artıq tutulub. Başqa ad seçin.'],
  PROFILE_NOT_FOUND: [404, 'Profil tapılmadı.'],
  INVALID_STATUS: [400, 'Yanlış status.'],
  INVALID_PRODUCT: [400, 'Məhsul məlumatlarında səhv var. Xanaları yoxlayın.'],
  SLUG_TAKEN: [409, 'Bu ünvan (slug) artıq istifadə olunur.'],
  INVALID_REQUEST: [400, 'Sorğu düzgün deyil.'],
  ROOM_NOT_FOUND: [404, 'Otaq tapılmadı. Kodu yoxlayın.'],
  ROOM_FULL: [409, 'Bu otaqda artıq iki oyunçu var.'],
  TOO_MANY_ROOMS: [409, 'Çox sayda açıq otağınız var. Köhnə oyunları bitirin.'],
  VERSION_CONFLICT: [409, 'Rəqib artıq gediş edib. Lövhə yeniləndi.'],
  INVALID_MOVE: [400, 'Bu gediş qaydalara uyğun deyil.'],
  NOT_YOUR_TURN: [409, 'Hələ sizin növbəniz deyil.'],
  GAME_NOT_ACTIVE: [409, 'Bu oyun hazırda aktiv deyil.'],
  CLAIM_TOO_EARLY: [409, 'Rəqibə gediş üçün daha çox vaxt verilir.'],
  ONLINE_UNAVAILABLE: [503, 'Onlayn oyunlar müvəqqəti əlçatan deyil.'],
  INVALID_PUBG_ID: [400, 'PUBG Mobile ID yalnız rəqəmlərdən ibarət olmalıdır (5–20 rəqəm).'],
  INVALID_DELTA_ID: [400, 'Delta Force ID yalnız rəqəmlərdən ibarət olmalıdır (5–20 rəqəm).'],
  INVALID_EMAIL: [400, 'E-poçt ünvanını düzgün yazın, məsələn: ad@gmail.com.'],
  INVALID_PHONE: [400, 'Mobil nömrəni düzgün yazın, məsələn: +994 50 123 45 67.'],
  INVALID_CART: [400, 'Səbət boşdur və ya düzgün deyil. Paketləri yenidən seçin.'],
  UC_PACKAGE_UNAVAILABLE: [409, 'Səbətdəki paketlərdən biri artıq satışda deyil. Səhifəni yeniləyin.'],
  TOO_MANY_ORDERS: [429, 'Qısa müddətdə çox sifariş verildi. Bir neçə dəqiqə sonra yenidən cəhd edin.'],
  WITHDRAW_CLOSED: [409, '15 saniyəlik imtina müddəti bitib. Sifarişi dəyişmək üçün satıcı sizinlə əlaqə saxlayanda bildirin.'],
  INVALID_PRICE: [400, 'Qiymət düzgün deyil. 0-dan böyük rəqəm yazın.'],
};

export function storeError(code) {
  const [status, message] = STORE_ERRORS[code] || [400, STORE_ERRORS.INVALID_REQUEST[1]];
  return new HttpError(status, code, message);
}

/** Access token from the cookie, or 401 SESSION_EXPIRED (the browser then refreshes). */
export function requireAccessToken(req) {
  const { accessToken } = readSessionTokens(req);
  if (!accessToken) throw storeError('SESSION_EXPIRED');
  return accessToken;
}

/**
 * Turns a failed PostgREST/RPC result into an HttpError.
 * Known codes raised by our functions arrive as { code: 'P0001', message: 'CODE' }.
 */
export function upstreamError(result, context) {
  const d = (result && result.data) || {};
  const pgCode = String(d.code || '');
  const message = String(d.message || '');

  if (result.status === 401 || pgCode === 'PGRST301' || pgCode === 'PGRST303') {
    return storeError('SESSION_EXPIRED');
  }
  if (pgCode === 'P0001' && message === 'SERVER_SECRET') {
    console.error(`[${context}] game server secret rejected by the database (GAME_SERVER_SECRET mismatch)`);
    return storeError('ONLINE_UNAVAILABLE');
  }
  if (pgCode === 'P0001' && STORE_ERRORS[message]) return storeError(message);
  if (pgCode === '23505' && message.includes('profiles_username_unique')) return storeError('USERNAME_TAKEN');
  if (pgCode === '23505' && message.includes('products_slug_key')) return storeError('SLUG_TAKEN');
  if (pgCode === '23514' || pgCode === '22P02' || pgCode === '22003' || pgCode === '23502') {
    return storeError(context === 'admin' ? 'INVALID_PRODUCT' : 'INVALID_REQUEST');
  }
  if (result.status === 403 || pgCode === '42501') return storeError('FORBIDDEN');
  if (result.status === 404 && pgCode === 'PGRST202') {
    // Function missing: the store migration has not been applied yet.
    console.error(`[${context}] store function missing (migration 004 not applied?)`);
    return new HttpError(503, 'UPSTREAM_UNAVAILABLE', MESSAGES.UPSTREAM_UNAVAILABLE);
  }
  console.error(`[${context}] upstream error:`, result.status, pgCode || 'no_code');
  return new HttpError(503, 'UPSTREAM_UNAVAILABLE', MESSAGES.UPSTREAM_UNAVAILABLE);
}

const toNumber = (v) => (v === null || v === undefined ? 0 : Number(v));

export function publicProduct(row) {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    summary: row.summary || '',
    description: row.description || '',
    kind: row.kind,
    platform: row.platform,
    region: row.region,
    price: toNumber(row.price),
    currency: row.currency || 'AZN',
    availability: row.availability,
    coverUrl: row.cover_url || '',
  };
}

export function adminProduct(row) {
  return {
    ...publicProduct(row),
    isPublished: Boolean(row.is_published),
    sortOrder: row.sort_order,
    updatedAt: row.updated_at,
  };
}

export function publicOrder(row) {
  return {
    id: row.id,
    orderNo: row.order_no,
    status: row.status,
    productSlug: row.product_slug,
    productTitle: row.product_title,
    productPlatform: row.product_platform,
    productRegion: row.product_region,
    productCoverUrl: row.product_cover_url || '',
    unitPrice: toNumber(row.unit_price),
    currency: row.currency || 'AZN',
    customerNote: row.customer_note || '',
    adminNote: row.admin_note || '',
    createdAt: row.created_at,
    statusChangedAt: row.status_changed_at,
  };
}

export function adminOrder(row) {
  return {
    ...publicOrder(row),
    customerEmail: row.customer_email || '',
    customerUsername: row.customer_username || '',
  };
}

const ucItems = (items) => (Array.isArray(items) ? items : []).map((i) => ({
  uc: toNumber(i && i.uc), qty: toNumber(i && i.qty), price: toNumber(i && i.price),
}));

/** A top-up order as its customer sees it (no contact data: the browser already has it). */
export function publicUcOrder(row) {
  return {
    id: row.id,
    orderNo: row.order_no,
    status: row.status,
    items: ucItems(row.items),
    totalUc: toNumber(row.total_uc),
    total: toNumber(row.total),
    currency: row.currency || 'AZN',
    pubgId: row.pubg_id || row.player_id || '',
    adminNote: row.admin_note || '',
    cancelUntil: row.cancel_until,
    createdAt: row.created_at,
    serverNow: row.server_now,
  };
}

export function adminUcOrder(row) {
  return {
    id: row.id,
    orderNo: row.order_no,
    status: row.status,
    pubgId: row.pubg_id || row.player_id || '',
    email: row.email,
    phone: row.phone,
    items: ucItems(row.items),
    totalUc: toNumber(row.total_uc),
    total: toNumber(row.total),
    currency: row.currency || 'AZN',
    adminNote: row.admin_note || '',
    createdAt: row.created_at,
    statusChangedAt: row.status_changed_at,
  };
}

export function ucPackage(row) {
  return {
    uc: toNumber(row.uc),
    price: toNumber(row.price),
    sourcePrice: row.source_price === null || row.source_price === undefined ? null : toNumber(row.source_price),
    isActive: row.is_active !== false,
  };
}

export const UC_PACKAGE_COLUMNS = 'uc,price,source_price,is_active';

export const PRODUCT_COLUMNS =
  'id,slug,title,summary,description,kind,platform,region,price,currency,availability,cover_url,is_published,sort_order,updated_at';
export const ORDER_COLUMNS =
  'id,order_no,status,product_slug,product_title,product_platform,product_region,product_cover_url,unit_price,currency,customer_note,admin_note,created_at,status_changed_at';

/** Optional trimmed string with a maximum length; throws INVALID_REQUEST otherwise. */
export function optionalText(value, max, code = 'INVALID_REQUEST') {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') throw storeError(code);
  const text = value.trim();
  if (text.length > max) throw storeError(code);
  return text;
}
