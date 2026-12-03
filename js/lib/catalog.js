// VAZEDGAME — catalog data with a short in-memory cache.
import { get } from './api.js';

let cache = null;
let cachedAt = 0;

export async function loadProducts({ fresh = false } = {}) {
  if (!fresh && cache && Date.now() - cachedAt < 60_000) return cache;
  const data = await get('/api/catalog');
  cache = data.products || [];
  cachedAt = Date.now();
  return cache;
}

export async function loadProduct(slug) {
  const known = cache && cache.find((p) => p.slug === slug);
  if (known) return known;
  const data = await get(`/api/catalog?slug=${encodeURIComponent(slug)}`);
  return data.product;
}

export function invalidateCatalog() {
  cache = null;
}
