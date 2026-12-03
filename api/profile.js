/**
 * VAZEDGAME — Profile (signed-in users)
 *
 * POST /api/profile { username, displayName? } → { profile: { username, displayName } }
 *
 * Runs the update_my_profile database function, which only ever changes the
 * caller's own row. The username stays unique regardless of letter case.
 */

import {
  setBaseHeaders, sendJson, sendError, sendFailure, methodNotAllowed,
  assertStateChangingRequest, readJsonBody, getClientIp, MESSAGES,
} from './_lib/http.js';
import { consume, LIMITS } from './_lib/rate-limit.js';
import { getConfig, rpc } from './_lib/supabase.js';
import { requireAccessToken, storeError, upstreamError, optionalText } from './_lib/store.js';

const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,30}$/;

export default async function handler(req, res) {
  setBaseHeaders(res);
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);
  if (!getConfig()) return sendError(res, 500, 'SERVER_CONFIG', MESSAGES.SERVER_CONFIG);

  try {
    assertStateChangingRequest(req);
    consume(`profile-ip:${getClientIp(req)}`, LIMITS.PROFILE_PER_IP.limit, LIMITS.PROFILE_PER_IP.windowMs);
    const token = requireAccessToken(req);
    const body = await readJsonBody(req);

    const username = typeof body.username === 'string' ? body.username.trim() : '';
    if (!USERNAME_PATTERN.test(username)) throw storeError('INVALID_USERNAME');
    const displayName = optionalText(body.displayName, 60, 'INVALID_DISPLAY_NAME');

    const result = await rpc('update_my_profile', { p_username: username, p_display_name: displayName || null }, token);
    if (!result.ok || !result.data) throw upstreamError(result, 'profile');
    return sendJson(res, 200, {
      success: true,
      profile: { username: result.data.username, displayName: result.data.display_name || '' },
    });
  } catch (err) {
    return sendFailure(res, err, 'profile');
  }
}
