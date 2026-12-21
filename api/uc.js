/**
 * VAZEDGAME — top-ups by player ID (no account needed): PUBG Mobile UC and
 * Delta Force Delta Coins.
 *
 * Every request may name its game: ?game=delta-force on GET, `game` in the
 * body on POST. Without a name it is PUBG Mobile. The answers look the same
 * for both games: `uc` is the amount of the game's currency, `pubgId` the
 * player's ID in that game.
 *
 * GET  /api/uc[?game=delta-force]                     → { packages: [{ uc, price }] }
 * POST /api/uc { action: 'create', items: [{ uc, qty }], pubgId, email, phone }
 *                                                     → 201 { order, key }
 * POST /api/uc { action: 'withdraw', id, key }        → { order }  within 15 s of confirming
 * POST /api/uc { action: 'finalize', id, key }        → { notified, mail }  after the 15 s
 * POST /api/uc { action: 'status', id, key }          → { order }
 *
 * The browser sends amounts and quantities only; prices come from the
 * database. `key` is a random secret made here and returned once: only the
 * customer's browser holds it, the database keeps its SHA-256 hash. With it
 * the customer can withdraw the order in the first 15 seconds and see its
 * status later. Once the 15 seconds are over the order shows up in the
 * admin panel, and `finalize` e-mails it to the seller (once).
 */

import { randomBytes, createHash } from 'node:crypto';
import {
  setBaseHeaders, sendJson, sendError, sendFailure, methodNotAllowed,
  assertStateChangingRequest, readJsonBody, getClientIp, MESSAGES,
} from './_lib/http.js';
import { consume, LIMITS } from './_lib/rate-limit.js';
import { getConfig, rpc, select, UUID_PATTERN } from './_lib/supabase.js';
import { publicUcOrder, topupGame, ucPackage, UC_PACKAGE_COLUMNS, storeError, upstreamError } from './_lib/store.js';
import { sendUcOrderMail } from './_lib/mail.js';

const KEY_PATTERN = /^[A-Za-z0-9_-]{32}$/;
const hashKey = (key) => createHash('sha256').update(key).digest('hex');

/** Same rules as the database; checked here first so bad input costs no round trip. */
export function normalizeContact(body, game = topupGame()) {
  const pubgId = typeof body.pubgId === 'string' ? body.pubgId.trim() : '';
  if (!/^[0-9]{5,20}$/.test(pubgId)) throw storeError(game.invalidId);
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (email.length < 6 || email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw storeError('INVALID_EMAIL');
  const phone = typeof body.phone === 'string' ? body.phone.replace(/[\s().-]/g, '') : '';
  if (!/^\+?[0-9]{7,15}$/.test(phone)) throw storeError('INVALID_PHONE');
  return { pubgId, email, phone };
}

export function normalizeItems(items) {
  if (!Array.isArray(items) || items.length < 1 || items.length > 20) throw storeError('INVALID_CART');
  const seen = new Set();
  return items.map((item) => {
    const uc = item && item.uc;
    const qty = item && item.qty;
    if (!Number.isInteger(uc) || uc < 1 || uc > 100000 || !Number.isInteger(qty) || qty < 1 || qty > 10 || seen.has(uc)) {
      throw storeError('INVALID_CART');
    }
    seen.add(uc);
    return { uc, qty };
  });
}

function orderRef(body) {
  const id = typeof body.id === 'string' ? body.id : '';
  const key = typeof body.key === 'string' ? body.key : '';
  if (!UUID_PATTERN.test(id) || !KEY_PATTERN.test(key)) throw storeError('ORDER_NOT_FOUND');
  return { p_id: id, p_cancel_hash: hashKey(key) };
}

async function handleGet(req, res) {
  const params = new URL(req.url || '/', 'http://local').searchParams;
  const game = topupGame(params.get('game'));
  const result = await select(`${game.db}_packages?select=${UC_PACKAGE_COLUMNS}&is_active=eq.true&order=uc.asc`);
  if (!result.ok || !Array.isArray(result.data)) throw upstreamError(result, 'uc');
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=30, stale-while-revalidate=120');
  return sendJson(res, 200, {
    success: true,
    packages: result.data.map(ucPackage).map(({ uc, price }) => ({ uc, price })),
  });
}

async function handlePost(req, res) {
  assertStateChangingRequest(req);
  const body = await readJsonBody(req);
  const game = topupGame(body.game);

  if (body.action === 'create') {
    consume(`uc-order-ip:${getClientIp(req)}`, LIMITS.UC_ORDER_PER_IP.limit, LIMITS.UC_ORDER_PER_IP.windowMs);
    const items = normalizeItems(body.items);
    const { pubgId, email, phone } = normalizeContact(body, game);
    const key = randomBytes(24).toString('base64url');
    const result = await rpc(`${game.db}_create_order`, {
      p_items: items, [`p_${game.idColumn}`]: pubgId, p_email: email, p_phone: phone, p_cancel_hash: hashKey(key),
    });
    if (!result.ok || !result.data || !result.data.id) throw upstreamError(result, 'uc');
    return sendJson(res, 201, { success: true, order: publicUcOrder(result.data), key });
  }

  if (body.action === 'withdraw') {
    const result = await rpc(`${game.db}_withdraw_order`, orderRef(body));
    if (!result.ok || !result.data || !result.data.id) throw upstreamError(result, 'uc');
    return sendJson(res, 200, { success: true, order: publicUcOrder(result.data) });
  }

  if (body.action === 'finalize') {
    const result = await rpc(`${game.db}_claim_notification`, orderRef(body));
    if (!result.ok) throw upstreamError(result, 'uc');
    const row = result.data;
    if (!row || !row.id) return sendJson(res, 200, { success: true, notified: false });
    const mail = await sendUcOrderMail({
      orderNo: row.order_no, pubgId: row[game.idColumn], email: row.email, phone: row.phone,
      items: publicUcOrder(row).items, totalUc: Number(row.total_uc), total: Number(row.total),
      createdAt: row.created_at,
    }, game);
    return sendJson(res, 200, { success: true, notified: true, mail });
  }

  if (body.action === 'status') {
    const result = await rpc(`${game.db}_order_status`, orderRef(body));
    if (!result.ok || !result.data || !result.data.id) throw upstreamError(result, 'uc');
    return sendJson(res, 200, { success: true, order: publicUcOrder(result.data) });
  }

  throw storeError('INVALID_REQUEST');
}

export default async function handler(req, res) {
  setBaseHeaders(res);
  if (req.method !== 'GET' && req.method !== 'POST') return methodNotAllowed(res, ['GET', 'POST']);
  if (!getConfig()) return sendError(res, 500, 'SERVER_CONFIG', MESSAGES.SERVER_CONFIG);

  try {
    consume(`uc-ip:${getClientIp(req)}`, LIMITS.UC_PER_IP.limit, LIMITS.UC_PER_IP.windowMs);
    if (req.method === 'GET') return await handleGet(req, res);
    return await handlePost(req, res);
  } catch (err) {
    return sendFailure(res, err, 'uc');
  }
}
