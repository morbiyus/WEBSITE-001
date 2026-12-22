/**
 * VAZEDGAME — Online rooms for Şahmat, Nərd, Domino and Dəniz döyüşü (two players).
 *
 * GET  /api/rooms?id=<uuid>[&v=<version>]   → room view, or { changed: false } if v is current
 * GET  /api/rooms?list=1                    → { rooms: [...] } my recent rooms
 * POST /api/rooms { action: 'create', game[, variant] }    → room view (host = player 0);
 *                                                            domino variant: '101' | 'telefon'
 * POST /api/rooms { action: 'join', code }                 → room view (guest = player 1)
 * POST /api/rooms { action: 'move', id, version, move }    → room view
 * POST /api/rooms { action: 'resign' | 'claim' | 'rematch', id, version }
 *
 * The server is the referee: moves are validated with the same rules engines
 * the browser uses (js/engines), dice and tiles come from crypto randomness,
 * and each player only ever receives their own view (domino hands and
 * fleets stay hidden). Database access goes through functions that require
 * GAME_SERVER_SECRET, so a player cannot write the room directly.
 *
 * Nərd has a move clock: when the side to move does nothing for 2 minutes the
 * next look at the room (a poll or a late move) calls the game off with no
 * winner (result reason 'idle'); the view says how long is left (idleLeftMs).
 */

import { randomInt } from 'node:crypto';
import {
  setBaseHeaders, sendJson, sendError, sendFailure, methodNotAllowed,
  assertStateChangingRequest, readJsonBody, getClientIp, MESSAGES,
} from './_lib/http.js';
import { consume, LIMITS } from './_lib/rate-limit.js';
import { getConfig, rpc, UUID_PATTERN } from './_lib/supabase.js';
import { requireAccessToken, storeError, upstreamError } from './_lib/store.js';
import { GAMES } from '../js/engines/registry.js';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no I, O, 0, 1
const CLAIM_AFTER_MS = 3 * 60 * 1000;

const rng = () => randomInt(0, 2 ** 32) / 2 ** 32;
const newCode = () => Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(0, CODE_ALPHABET.length)]).join('');

function secret() {
  const value = (process.env.GAME_SERVER_SECRET || '').trim();
  if (value.length < 32) throw storeError('ONLINE_UNAVAILABLE');
  return value;
}

/** The user id (JWT `sub`); PostgREST verifies the token, this only identifies the seat. */
function userIdFromToken(token) {
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    if (UUID_PATTERN.test(String(payload.sub || ''))) return payload.sub;
  } catch {
    // fall through
  }
  throw storeError('SESSION_EXPIRED');
}

async function call(fn, args, token) {
  const result = await rpc(fn, { p_secret: secret(), ...args }, token);
  if (!result.ok || !result.data || typeof result.data !== 'object') throw upstreamError(result, 'rooms');
  return result.data;
}

/** Nərd: a game nobody moves in for the game's idle limit is called off. */
const idleLimit = (game) => (game && game.idleLimitMs) || 0;
const idleFor = (room) => Date.now() - new Date(room.updated_at).getTime();
const idleExpired = (room, game) => room.status === 'playing' && idleLimit(game) > 0 && idleFor(room) > idleLimit(game);

/** Calls an idle game off (no winner). If someone saved first, the room as it is now. */
async function callOff(room, token) {
  const game = GAMES[room.game];
  const turn = game.turn(room.state);
  try {
    return await save(room, token, room.state, { winner: null, reason: 'idle', idle: typeof turn === 'number' ? turn : null, points: 0 });
  } catch (err) {
    if (err.code !== 'VERSION_CONFLICT') throw err;
    return call('game_room_get', { p_id: room.id }, token);
  }
}

function seatOf(room, userId) {
  if (room.host_id === userId) return 0;
  if (room.guest_id === userId) return 1;
  throw storeError('ROOM_NOT_FOUND');
}

/** What one player receives: never the other player's hidden information. */
function view(room, userId) {
  const game = GAMES[room.game];
  const you = seatOf(room, userId);
  const turn = room.status === 'playing' ? game.turn(room.state) : null;
  const idleMs = idleFor(room);
  const limit = idleLimit(game);
  return {
    id: room.id,
    code: room.code,
    game: room.game,
    status: room.status,
    version: room.version,
    you,
    players: [room.host_name || 'Oyunçu 1', room.guest_name || null],
    turn,
    yourTurn: turn === you || turn === 'either',
    state: game.view(room.state, you),
    result: room.result,
    canClaim: room.status === 'playing' && turn !== null && turn !== you && turn !== 'either' && idleMs > CLAIM_AFTER_MS,
    updatedAt: room.updated_at,
    // The side to move has this long before the game is called off.
    ...(limit && room.status === 'playing' ? { idleLimitMs: limit, idleLeftMs: Math.max(0, limit - idleMs) } : {}),
  };
}

async function save(room, token, state, outcome, extra = {}) {
  const status = outcome ? 'finished' : 'playing';
  const result = outcome ? { ...outcome, ...extra } : null;
  return call('game_room_save', {
    p_id: room.id, p_version: room.version, p_state: state, p_status: status, p_result: result,
  }, token);
}

async function handlePost(req, res, token, userId) {
  assertStateChangingRequest(req);
  const body = await readJsonBody(req);

  if (body.action === 'create') {
    consume(`room-create:${getClientIp(req)}`, LIMITS.ROOM_CREATE_PER_IP.limit, LIMITS.ROOM_CREATE_PER_IP.windowMs);
    const game = GAMES[body.game];
    if (!game) throw storeError('INVALID_REQUEST');
    for (let attempt = 0; attempt < 5; attempt++) {
      const state = game.create(rng, { variant: typeof body.variant === 'string' ? body.variant : undefined });
      const result = await rpc('game_room_create', { p_secret: secret(), p_game: body.game, p_code: newCode(), p_state: state }, token);
      if (result.ok && result.data) return sendJson(res, 201, { success: true, room: view(result.data, userId) });
      if (result.data && result.data.code === '23505') continue; // code collision: try another
      throw upstreamError(result, 'rooms');
    }
    throw storeError('ONLINE_UNAVAILABLE');
  }

  if (body.action === 'join') {
    const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
    if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) throw storeError('ROOM_NOT_FOUND');
    const room = await call('game_room_join', { p_code: code }, token);
    return sendJson(res, 200, { success: true, room: view(room, userId) });
  }

  const id = typeof body.id === 'string' ? body.id : '';
  if (!UUID_PATTERN.test(id)) throw storeError('ROOM_NOT_FOUND');
  const room = await call('game_room_get', { p_id: id }, token);
  const you = seatOf(room, userId);
  const game = GAMES[room.game];
  if (!game) throw storeError('ROOM_NOT_FOUND');
  // Too late: the turn's time ran out, so the game is called off instead.
  if (body.action !== 'rematch' && idleExpired(room, game)) {
    const saved = await callOff(room, token);
    return sendJson(res, 200, { success: true, room: view(saved, userId) });
  }
  // A stale client (opponent already moved) gets the fresh room instead.
  if (body.version !== undefined && body.version !== room.version) throw storeError('VERSION_CONFLICT');

  if (body.action === 'rematch') {
    if (room.status !== 'finished') throw storeError('GAME_NOT_ACTIVE');
    const saved = await save(room, token, game.create(rng, game.options ? game.options(room.state) : {}), null);
    return sendJson(res, 200, { success: true, room: view(saved, userId) });
  }

  if (room.status !== 'playing') throw storeError('GAME_NOT_ACTIVE');

  if (body.action === 'resign') {
    const saved = await save(room, token, room.state, { winner: 1 - you, reason: 'resign', points: 1 });
    return sendJson(res, 200, { success: true, room: view(saved, userId) });
  }

  if (body.action === 'claim') {
    const turn = game.turn(room.state);
    const idleMs = Date.now() - new Date(room.updated_at).getTime();
    if (turn === you || turn === 'either' || idleMs <= CLAIM_AFTER_MS) throw storeError('CLAIM_TOO_EARLY');
    const saved = await save(room, token, room.state, { winner: you, reason: 'timeout', points: 1 });
    return sendJson(res, 200, { success: true, room: view(saved, userId) });
  }

  if (body.action === 'move') {
    const turn = game.turn(room.state);
    if (turn !== you && turn !== 'either') throw storeError('NOT_YOUR_TURN');
    if (!body.move || typeof body.move !== 'object' || Array.isArray(body.move)) throw storeError('INVALID_MOVE');
    const next = game.apply(room.state, you, body.move, rng);
    if (!next) throw storeError('INVALID_MOVE');
    const saved = await save(room, token, next, game.outcome(next));
    return sendJson(res, 200, { success: true, room: view(saved, userId) });
  }

  throw storeError('INVALID_REQUEST');
}

async function handleGet(req, res, token, userId) {
  const params = new URL(req.url || '/', 'http://local').searchParams;
  if (params.get('list') !== null) {
    const rooms = await call('game_room_list', {}, token);
    return sendJson(res, 200, {
      success: true,
      rooms: (Array.isArray(rooms) ? rooms : []).map((r) => ({
        id: r.id, code: r.code, game: r.game, status: r.status, updatedAt: r.updated_at, isHost: r.is_host, opponent: r.opponent || null,
      })),
    });
  }
  const id = params.get('id') || '';
  if (!UUID_PATTERN.test(id)) throw storeError('ROOM_NOT_FOUND');
  let room = await call('game_room_get', { p_id: id }, token);
  if (idleExpired(room, GAMES[room.game])) {
    seatOf(room, userId); // only a player may call it off
    room = await callOff(room, token);
  }
  const known = params.get('v');
  if (known !== null && Number(known) === room.version) {
    return sendJson(res, 200, { success: true, changed: false, version: room.version });
  }
  return sendJson(res, 200, { success: true, changed: true, room: view(room, userId) });
}

export default async function handler(req, res) {
  setBaseHeaders(res);
  if (req.method !== 'GET' && req.method !== 'POST') return methodNotAllowed(res, ['GET', 'POST']);
  if (!getConfig()) return sendError(res, 500, 'SERVER_CONFIG', MESSAGES.SERVER_CONFIG);

  try {
    consume(`rooms-ip:${getClientIp(req)}`, LIMITS.ROOMS_PER_IP.limit, LIMITS.ROOMS_PER_IP.windowMs);
    const token = requireAccessToken(req);
    const userId = userIdFromToken(token);
    if (req.method === 'GET') return await handleGet(req, res, token, userId);
    return await handlePost(req, res, token, userId);
  } catch (err) {
    return sendFailure(res, err, 'rooms');
  }
}
