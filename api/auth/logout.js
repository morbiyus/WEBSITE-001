/**
 * VAZEDGAME — Logout
 *
 * Endpoint: POST /api/auth/logout
 *
 * Revokes the current Supabase session (best effort) and always clears the
 * session cookies, including copies left by older builds at Path=/.
 */

import {
  setBaseHeaders,
  sendJson,
  sendFailure,
  methodNotAllowed,
  assertStateChangingRequest,
} from '../_lib/http.js';
import { endSession } from '../_lib/session.js';
import { clearSessionCookies } from '../_lib/cookies.js';
import { getConfig } from '../_lib/supabase.js';

export default async function handler(req, res) {
  setBaseHeaders(res);

  if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);

  try {
    assertStateChangingRequest(req);
    const cookies = getConfig() ? await endSession(req) : clearSessionCookies();
    res.setHeader('Set-Cookie', cookies);
    return sendJson(res, 200, { success: true, message: 'Sistemdən çıxış etdiniz.' });
  } catch (err) {
    return sendFailure(res, err, 'logout');
  }
}
