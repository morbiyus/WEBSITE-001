/**
 * VAZEDGAME — in-memory rate limiter for the auth API.
 *
 * Fixed-window counters kept in the memory of the running function instance.
 * This needs no paid service and no database change, but it is best-effort:
 * each Vercel instance keeps its own counters and they reset on a cold start.
 * Supabase Auth's own server-side rate limits remain the outer safety net.
 * A shared Postgres-backed store is proposed separately for later.
 */

import { createHash } from 'node:crypto';
import { HttpError, MESSAGES } from './http.js';

const MAX_KEYS = 10000;
const buckets = new Map(); // key -> { count, resetAt }

function prune(now) {
  for (const [key, entry] of buckets) {
    if (entry.resetAt <= now) buckets.delete(key);
  }
  // Still too many live keys: drop the oldest (Map keeps insertion order).
  while (buckets.size > MAX_KEYS) {
    buckets.delete(buckets.keys().next().value);
  }
}

function current(key, now) {
  const entry = buckets.get(key);
  if (!entry || entry.resetAt <= now) return null;
  return entry;
}

/** Records one event for `key` in a window of `windowMs`. */
export function hit(key, windowMs, now = Date.now()) {
  let entry = current(key, now);
  if (!entry) {
    entry = { count: 0, resetAt: now + windowMs };
    buckets.set(key, entry);
  }
  entry.count += 1;
  if (buckets.size > MAX_KEYS) prune(now);
  return entry;
}

/** Throws 429 if `key` already reached `limit` events in its window. */
export function assertNotLimited(key, limit, now = Date.now()) {
  const entry = current(key, now);
  if (entry && entry.count >= limit) {
    const retryAfter = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    throw new HttpError(429, 'RATE_LIMITED', MESSAGES.RATE_LIMITED, { 'Retry-After': String(retryAfter) });
  }
}

/** Counts this request and throws 429 when it exceeds `limit`. */
export function consume(key, limit, windowMs, now = Date.now()) {
  assertNotLimited(key, limit, now);
  hit(key, windowMs, now);
}

/** Keys derived from personal data (emails) are hashed before storage. */
export function hashKey(value) {
  return createHash('sha256').update(String(value)).digest('hex').slice(0, 32);
}

/** Test helper: clears all counters. */
export function resetRateLimits() {
  buckets.clear();
}

export const LIMITS = {
  LOGIN_PER_IP: { limit: 20, windowMs: 15 * 60 * 1000 },
  LOGIN_FAILURES_PER_EMAIL: { limit: 5, windowMs: 15 * 60 * 1000 },
  REGISTER_PER_IP: { limit: 5, windowMs: 60 * 60 * 1000 },
  SESSION_PER_IP: { limit: 120, windowMs: 5 * 60 * 1000 },
  CATALOG_PER_IP: { limit: 300, windowMs: 5 * 60 * 1000 },
  STORE_PER_IP: { limit: 300, windowMs: 5 * 60 * 1000 },
  ORDER_CREATE_PER_IP: { limit: 20, windowMs: 60 * 60 * 1000 },
  PROFILE_PER_IP: { limit: 30, windowMs: 60 * 60 * 1000 },
  ROOMS_PER_IP: { limit: 600, windowMs: 5 * 60 * 1000 },
  ROOM_CREATE_PER_IP: { limit: 30, windowMs: 60 * 60 * 1000 },
  UC_PER_IP: { limit: 300, windowMs: 5 * 60 * 1000 },
  UC_ORDER_PER_IP: { limit: 10, windowMs: 60 * 60 * 1000 },
};
