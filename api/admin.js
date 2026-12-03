/**
 * VAZEDGAME — Admin (users listed in public.admins only)
 *
 * GET  /api/admin?view=orders[&status=pending] → { orders: [...] } with customer contact
 * GET  /api/admin?view=products               → { products: [...] } including unpublished
 * POST /api/admin { action: 'set-status', id, status, note? } → { order }
 * POST /api/admin { action: 'save-product', product: {...} }  → { product }
 *
 * Every database function re-checks is_admin(); this endpoint checks it too so
 * non-admins get a clear 403 before any work is done.
 */

import {
  setBaseHeaders, sendJson, sendError, sendFailure, methodNotAllowed,
  assertStateChangingRequest, readJsonBody, getClientIp, MESSAGES,
} from './_lib/http.js';
import { consume, LIMITS } from './_lib/rate-limit.js';
import { getConfig, rpc, select, isAdmin, UUID_PATTERN } from './_lib/supabase.js';
import {
  SLUG_PATTERN, AVAILABILITY, ORDER_STATUSES, KINDS, PRODUCT_COLUMNS,
  adminOrder, adminProduct, publicOrder, requireAccessToken, storeError, upstreamError, optionalText,
} from './_lib/store.js';

function validateProduct(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw storeError('INVALID_PRODUCT');
  const text = (key, min, max) => {
    const value = optionalText(input[key], max, 'INVALID_PRODUCT');
    if (value.length < min) throw storeError('INVALID_PRODUCT');
    return value;
  };
  const id = input.id ? String(input.id) : '';
  if (id && !UUID_PATTERN.test(id)) throw storeError('INVALID_PRODUCT');
  const slug = text('slug', 1, 60);
  if (!SLUG_PATTERN.test(slug)) throw storeError('INVALID_PRODUCT');
  const kind = input.kind || 'digital';
  const availability = input.availability || 'available';
  if (!KINDS.includes(kind) || !AVAILABILITY.includes(availability)) throw storeError('INVALID_PRODUCT');
  const price = Number(input.price);
  if (!Number.isFinite(price) || price < 0 || price > 100000) throw storeError('INVALID_PRODUCT');
  const coverUrl = optionalText(input.coverUrl, 500, 'INVALID_PRODUCT');
  if (coverUrl && !/^https:\/\/[^\s"'<>]+$/.test(coverUrl) && !/^\/img\/[a-z0-9/_.-]+$/.test(coverUrl)) {
    throw storeError('INVALID_PRODUCT');
  }
  const sortOrder = input.sortOrder === undefined || input.sortOrder === '' ? 100 : Number(input.sortOrder);
  if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 100000) throw storeError('INVALID_PRODUCT');

  return {
    id: id || null,
    slug,
    title: text('title', 1, 80),
    summary: text('summary', 0, 200),
    description: text('description', 0, 4000),
    kind,
    platform: text('platform', 1, 40),
    region: text('region', 1, 40),
    price: Math.round(price * 100) / 100,
    availability,
    cover_url: coverUrl,
    is_published: Boolean(input.isPublished),
    sort_order: sortOrder,
  };
}

async function handleGet(req, res, token) {
  const params = new URL(req.url || '/', 'http://local').searchParams;
  const view = params.get('view');
  if (view === 'orders') {
    const status = params.get('status');
    if (status !== null && !ORDER_STATUSES.includes(status)) throw storeError('INVALID_STATUS');
    const result = await rpc('admin_list_orders', { p_status: status }, token);
    if (!result.ok || !Array.isArray(result.data)) throw upstreamError(result, 'admin');
    return sendJson(res, 200, { success: true, orders: result.data.map(adminOrder) });
  }
  if (view === 'products') {
    const result = await select(`products?select=${PRODUCT_COLUMNS}&order=sort_order.asc,created_at.desc&limit=500`, token);
    if (!result.ok || !Array.isArray(result.data)) throw upstreamError(result, 'admin');
    return sendJson(res, 200, { success: true, products: result.data.map(adminProduct) });
  }
  throw storeError('INVALID_REQUEST');
}

async function handlePost(req, res, token) {
  assertStateChangingRequest(req);
  const body = await readJsonBody(req);

  if (body.action === 'set-status') {
    const id = typeof body.id === 'string' ? body.id : '';
    if (!UUID_PATTERN.test(id)) throw storeError('ORDER_NOT_FOUND');
    if (!ORDER_STATUSES.includes(body.status)) throw storeError('INVALID_STATUS');
    const note = optionalText(body.note, 500, 'NOTE_TOO_LONG');
    const result = await rpc('admin_set_order_status', { p_id: id, p_status: body.status, p_admin_note: note || null }, token);
    if (!result.ok || !result.data || !result.data.id) throw upstreamError(result, 'admin');
    return sendJson(res, 200, { success: true, order: publicOrder(result.data) });
  }

  if (body.action === 'save-product') {
    const product = validateProduct(body.product);
    const result = await rpc('admin_save_product', { p: product }, token);
    if (!result.ok || !result.data || !result.data.id) throw upstreamError(result, 'admin');
    return sendJson(res, 200, { success: true, product: adminProduct(result.data) });
  }

  throw storeError('INVALID_REQUEST');
}

export default async function handler(req, res) {
  setBaseHeaders(res);
  if (req.method !== 'GET' && req.method !== 'POST') return methodNotAllowed(res, ['GET', 'POST']);
  if (!getConfig()) return sendError(res, 500, 'SERVER_CONFIG', MESSAGES.SERVER_CONFIG);

  try {
    consume(`admin-ip:${getClientIp(req)}`, LIMITS.STORE_PER_IP.limit, LIMITS.STORE_PER_IP.windowMs);
    const token = requireAccessToken(req);
    if (!(await isAdmin(token))) throw storeError('FORBIDDEN');
    if (req.method === 'GET') return await handleGet(req, res, token);
    return await handlePost(req, res, token);
  } catch (err) {
    return sendFailure(res, err, 'admin');
  }
}
