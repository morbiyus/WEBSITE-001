/**
 * VAZEDGAME — shared HTTP helpers for the auth API functions.
 *
 * Files in api/_lib are imported by the functions in api/auth. They are not
 * routes: vercel.json only builds and routes the listed function files.
 *
 * Every response goes through sendJson/sendError so that clients only ever
 * see fixed, Azerbaijani messages and never raw upstream (Supabase) errors.
 */

const MAX_BODY_BYTES = 8 * 1024;

export const MESSAGES = {
  METHOD_NOT_ALLOWED: 'Bu əməliyyat dəstəklənmir.',
  FORBIDDEN_ORIGIN: 'Sorğu rədd edildi.',
  UNSUPPORTED_MEDIA_TYPE: 'Sorğunun formatı yanlışdır.',
  INVALID_JSON: 'Sorğunun formatı yanlışdır.',
  PAYLOAD_TOO_LARGE: 'Sorğu çox böyükdür.',
  RATE_LIMITED: 'Çox sayda cəhd edildi. Zəhmət olmasa, bir az sonra yenidən cəhd edin.',
  SERVER_CONFIG: 'Server xətası baş verdi. Zəhmət olmasa, sonra yenidən cəhd edin.',
  UPSTREAM_UNAVAILABLE: 'Xidmət müvəqqəti olaraq əlçatan deyil. Zəhmət olmasa, sonra yenidən cəhd edin.',
};

export class HttpError extends Error {
  constructor(status, code, message, headers) {
    super(message);
    this.status = status;
    this.code = code;
    this.headers = headers || {};
  }
}

/** Headers applied to every auth API response. */
export function setBaseHeaders(res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}

export function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

export function sendError(res, status, code, message, headers) {
  if (headers) {
    for (const [name, value] of Object.entries(headers)) res.setHeader(name, value);
  }
  sendJson(res, status, { success: false, code, error: message });
}

/** Turns any thrown value into a safe response. Never exposes internals. */
export function sendFailure(res, err, context) {
  if (err instanceof HttpError) {
    return sendError(res, err.status, err.code, err.message, err.headers);
  }
  // Log only the error class/message of our own code — never request bodies,
  // tokens, emails or upstream payloads.
  console.error(`[${context}] unexpected error:`, err && err.name, err && err.message);
  return sendError(res, 503, 'UPSTREAM_UNAVAILABLE', MESSAGES.UPSTREAM_UNAVAILABLE);
}

export function methodNotAllowed(res, allowed) {
  return sendError(res, 405, 'METHOD_NOT_ALLOWED', MESSAGES.METHOD_NOT_ALLOWED, {
    Allow: allowed.join(', '),
  });
}

function headerValue(req, name) {
  const value = req.headers[name];
  return Array.isArray(value) ? value[0] : value;
}

function isLoopbackHost(hostname) {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
}

/**
 * CSRF defence for state-changing requests.
 *
 * Browsers always attach an Origin header to cross-origin POSTs and cannot be
 * made to forge it, so the request is accepted only when Origin names this
 * same site (the Host the request was sent to). If a browser omits Origin we
 * fall back to the Fetch Metadata header Sec-Fetch-Site. Requests with
 * neither are refused: this API is only meant to be called by the site's own
 * pages.
 */
export function assertSameOrigin(req) {
  const origin = headerValue(req, 'origin');
  const fetchSite = headerValue(req, 'sec-fetch-site');

  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') {
    throw new HttpError(403, 'FORBIDDEN_ORIGIN', MESSAGES.FORBIDDEN_ORIGIN);
  }

  if (!origin) {
    if (fetchSite === 'same-origin') return;
    throw new HttpError(403, 'FORBIDDEN_ORIGIN', MESSAGES.FORBIDDEN_ORIGIN);
  }

  let parsed;
  try {
    parsed = new URL(origin);
  } catch {
    throw new HttpError(403, 'FORBIDDEN_ORIGIN', MESSAGES.FORBIDDEN_ORIGIN);
  }

  const secure = parsed.protocol === 'https:' || (parsed.protocol === 'http:' && isLoopbackHost(parsed.hostname));
  const allowedHosts = [headerValue(req, 'host'), headerValue(req, 'x-forwarded-host')]
    .filter(Boolean)
    .map((h) => String(h).toLowerCase());

  if (!secure || !allowedHosts.includes(parsed.host.toLowerCase())) {
    throw new HttpError(403, 'FORBIDDEN_ORIGIN', MESSAGES.FORBIDDEN_ORIGIN);
  }
}

/**
 * Requires Content-Type: application/json. Cross-site HTML forms cannot send
 * this type, and cross-site fetch() would need a CORS preflight, which this
 * API never grants.
 */
export function assertJsonContentType(req) {
  const type = String(headerValue(req, 'content-type') || '').split(';')[0].trim().toLowerCase();
  if (type !== 'application/json') {
    throw new HttpError(415, 'UNSUPPORTED_MEDIA_TYPE', MESSAGES.UNSUPPORTED_MEDIA_TYPE);
  }
}

/** Origin + Content-Type checks for every state-changing request. */
export function assertStateChangingRequest(req) {
  assertSameOrigin(req);
  assertJsonContentType(req);
}

/**
 * Reads and parses a JSON object body with a size limit.
 * @vercel/node does not provide req.json(), so the stream is read directly.
 */
export function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let tooLarge = false;

    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        tooLarge = true;
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (tooLarge) {
        reject(new HttpError(413, 'PAYLOAD_TOO_LARGE', MESSAGES.PAYLOAD_TOO_LARGE));
        return;
      }
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw.trim()) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject(new HttpError(400, 'INVALID_JSON', MESSAGES.INVALID_JSON));
          return;
        }
        resolve(parsed);
      } catch {
        reject(new HttpError(400, 'INVALID_JSON', MESSAGES.INVALID_JSON));
      }
    });
    req.on('error', () => reject(new HttpError(400, 'INVALID_JSON', MESSAGES.INVALID_JSON)));
  });
}

/**
 * Client IP for rate limiting. On Vercel, x-real-ip and x-forwarded-for are
 * set by the platform edge (client-supplied values are overwritten).
 */
export function getClientIp(req) {
  const realIp = headerValue(req, 'x-real-ip');
  if (realIp) return String(realIp).trim();
  const forwarded = headerValue(req, 'x-forwarded-for');
  if (forwarded) return String(forwarded).split(',')[0].trim();
  return (req.socket && req.socket.remoteAddress) || 'unknown';
}
