/**
 * VAZEDGAME — Orders (signed-in users)
 *
 * GET  /api/orders                    → { orders: [...] }  own orders, newest first
 * GET  /api/orders?id=<uuid>          → { order }
 * POST /api/orders { action: 'create', slug, note? } → 201 { order }
 * POST /api/orders { action: 'cancel', id }          → { order }
 *
 * Orders are created by the create_order database function, which reads the
 * price from the product row. Payment is arranged by the seller after the
 * order is confirmed; no payment data passes through this API.
 */

import {
  setBaseHeaders, sendJson, sendError, sendFailure, methodNotAllowed,
  assertStateChangingRequest, readJsonBody, getClientIp, MESSAGES,
} from './_lib/http.js';
import { consume, LIMITS } from './_lib/rate-limit.js';
import { getConfig, rpc, select, UUID_PATTERN } from './_lib/supabase.js';
import {
  SLUG_PATTERN, ORDER_COLUMNS, publicOrder, requireAccessToken, storeError, upstreamError, optionalText,
} from './_lib/store.js';

async function handleGet(req, res, token) {
  const id = new URL(req.url || '/', 'http://local').searchParams.get('id');
  if (id !== null) {
    if (!UUID_PATTERN.test(id)) throw storeError('ORDER_NOT_FOUND');
    const result = await select(`orders?select=${ORDER_COLUMNS}&id=eq.${id}&limit=1`, token);
    if (!result.ok || !Array.isArray(result.data)) throw upstreamError(result, 'orders');
    if (result.data.length === 0) throw storeError('ORDER_NOT_FOUND');
    return sendJson(res, 200, { success: true, order: publicOrder(result.data[0]) });
  }
  // RLS limits rows to the caller's own orders (admins use /api/admin).
  const result = await select(`orders?select=${ORDER_COLUMNS}&user_id=eq.${await userIdFromToken(token)}&order=created_at.desc&limit=100`, token);
  if (!result.ok || !Array.isArray(result.data)) throw upstreamError(result, 'orders');
  return sendJson(res, 200, { success: true, orders: result.data.map(publicOrder) });
}

/** The `sub` claim of the user's JWT. PostgREST verifies the signature; this only filters. */
async function userIdFromToken(token) {
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    if (UUID_PATTERN.test(String(payload.sub || ''))) return payload.sub;
  } catch {
    // fall through
  }
  throw storeError('SESSION_EXPIRED');
}

async function handlePost(req, res, token) {
  assertStateChangingRequest(req);
  const body = await readJsonBody(req);

  if (body.action === 'create') {
    consume(`order-ip:${getClientIp(req)}`, LIMITS.ORDER_CREATE_PER_IP.limit, LIMITS.ORDER_CREATE_PER_IP.windowMs);
    const slug = typeof body.slug === 'string' ? body.slug : '';
    if (!SLUG_PATTERN.test(slug) || slug.length > 60) throw storeError('PRODUCT_NOT_FOUND');
    const note = optionalText(body.note, 500, 'NOTE_TOO_LONG');
    const result = await rpc('create_order', { p_slug: slug, p_note: note || null }, token);
    if (!result.ok || !result.data || !result.data.id) throw upstreamError(result, 'orders');
    return sendJson(res, 201, { success: true, order: publicOrder(result.data) });
  }

  if (body.action === 'cancel') {
    const id = typeof body.id === 'string' ? body.id : '';
    if (!UUID_PATTERN.test(id)) throw storeError('ORDER_NOT_FOUND');
    const result = await rpc('cancel_order', { p_id: id }, token);
    if (!result.ok || !result.data || !result.data.id) throw upstreamError(result, 'orders');
    return sendJson(res, 200, { success: true, order: publicOrder(result.data) });
  }

  throw storeError('INVALID_REQUEST');
}

export default async function handler(req, res) {
  setBaseHeaders(res);
  if (req.method !== 'GET' && req.method !== 'POST') return methodNotAllowed(res, ['GET', 'POST']);
  if (!getConfig()) return sendError(res, 500, 'SERVER_CONFIG', MESSAGES.SERVER_CONFIG);

  try {
    consume(`orders-ip:${getClientIp(req)}`, LIMITS.STORE_PER_IP.limit, LIMITS.STORE_PER_IP.windowMs);
    const token = requireAccessToken(req);
    if (req.method === 'GET') return await handleGet(req, res, token);
    return await handlePost(req, res, token);
  } catch (err) {
    return sendFailure(res, err, 'orders');
  }
}
