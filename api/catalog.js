/**
 * VAZEDGAME — Catalog
 *
 * GET /api/catalog            → { products: [...] } published products
 * GET /api/catalog?slug=snake → { product }
 *
 * Public: uses only the anon key (no user token). Cached briefly at the edge.
 */

import { setBaseHeaders, sendJson, sendError, sendFailure, methodNotAllowed, getClientIp, MESSAGES } from './_lib/http.js';
import { consume, LIMITS } from './_lib/rate-limit.js';
import { getConfig, select } from './_lib/supabase.js';
import { SLUG_PATTERN, PRODUCT_COLUMNS, publicProduct, storeError, upstreamError } from './_lib/store.js';

export default async function handler(req, res) {
  setBaseHeaders(res);
  // HEAD is answered like GET (Node drops the body); used by monitors and link previews.
  if (req.method !== 'GET' && req.method !== 'HEAD') return methodNotAllowed(res, ['GET', 'HEAD']);
  if (!getConfig()) return sendError(res, 500, 'SERVER_CONFIG', MESSAGES.SERVER_CONFIG);

  try {
    consume(`catalog-ip:${getClientIp(req)}`, LIMITS.CATALOG_PER_IP.limit, LIMITS.CATALOG_PER_IP.windowMs);
    const params = new URL(req.url || '/', 'http://local').searchParams;
    const slug = params.get('slug');

    let query = `products?select=${PRODUCT_COLUMNS}&is_published=eq.true&order=sort_order.asc,created_at.desc&limit=200`;
    if (slug !== null) {
      if (!SLUG_PATTERN.test(slug) || slug.length > 60) throw storeError('PRODUCT_NOT_FOUND');
      query += `&slug=eq.${encodeURIComponent(slug)}`;
    }

    const result = await select(query);
    if (!result.ok || !Array.isArray(result.data)) throw upstreamError(result, 'catalog');

    // Public data: let the CDN keep it for a minute.
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=300');
    if (slug !== null) {
      if (result.data.length === 0) throw storeError('PRODUCT_NOT_FOUND');
      return sendJson(res, 200, { success: true, product: publicProduct(result.data[0]) });
    }
    return sendJson(res, 200, { success: true, products: result.data.map(publicProduct) });
  } catch (err) {
    res.setHeader('Cache-Control', 'no-store');
    return sendFailure(res, err, 'catalog');
  }
}
