import { test, afterEach, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { run, mockFetch, USER_ID } from './helpers.mjs';

import rooms from '../api/rooms.js';
import { resetRateLimits } from '../api/_lib/rate-limit.js';
import { GAMES } from '../js/engines/registry.js';

const SECRET = 's'.repeat(48);
const OTHER_ID = '7a2d3c9f-2e3b-4d4c-8f9a-1b2c3d4e5f60';
const ROOM_ID = '33333333-3333-4333-8333-333333333333';

let fetchMock = null;
beforeEach(() => {
  resetRateLimits();
  process.env.GAME_SERVER_SECRET = SECRET;
});
afterEach(() => {
  if (fetchMock) fetchMock.restore();
  fetchMock = null;
});

const tokenFor = (sub) => `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({ sub, role: 'authenticated' })).toString('base64url')}.c2ln`;
const hostCookie = `supabase_access_token=${tokenFor(USER_ID)}`;
const guestCookie = `supabase_access_token=${tokenFor(OTHER_ID)}`;

const seq = (values) => { let i = 0; return () => values[i++ % values.length]; };

function roomRow(game, overrides = {}) {
  return {
    id: ROOM_ID, code: 'ABC234', game, status: 'playing', host_id: USER_ID, guest_id: OTHER_ID,
    state: GAMES[game].create(seq([0.1, 0.5, 0.9, 0.3, 0.7])), version: 3, result: null,
    created_at: '2026-12-05T10:00:00Z', updated_at: new Date().toISOString(),
    host_name: 'Ev', guest_name: 'Qonaq', ...overrides,
  };
}

test('rooms: no access cookie → 401; GET/POST only', async () => {
  fetchMock = mockFetch({});
  const res = await run(rooms, { method: 'GET', url: '/api/rooms?list=1' });
  assert.equal(res.statusCode, 401);
  assert.equal(res.body.code, 'SESSION_EXPIRED');
  assert.equal((await run(rooms, { method: 'DELETE', cookie: hostCookie })).statusCode, 405);
  assert.equal(fetchMock.calls.length, 0);
});

test('rooms: missing server secret → 503 without touching the database', async () => {
  delete process.env.GAME_SERVER_SECRET;
  fetchMock = mockFetch({});
  const res = await run(rooms, { body: { action: 'create', game: 'sahmat' }, cookie: hostCookie });
  assert.equal(res.statusCode, 503);
  assert.equal(res.body.code, 'ONLINE_UNAVAILABLE');
  assert.equal(fetchMock.calls.length, 0);
});

test('rooms: create sends the secret and a fresh server-made state; unknown game rejected', async () => {
  fetchMock = mockFetch({
    'POST /rest/v1/rpc/game_room_create': ({ body }) => ({ status: 200, body: { ...roomRow('sahmat'), status: 'waiting', guest_id: null, guest_name: null, code: body.p_code, state: body.p_state } }),
  });
  const res = await run(rooms, { body: { action: 'create', game: 'sahmat', state: { fen: 'hacked' } }, cookie: hostCookie });
  assert.equal(res.statusCode, 201);
  const sent = fetchMock.calls[0].body;
  assert.equal(sent.p_secret, SECRET);
  assert.match(sent.p_code, /^[A-HJ-NP-Z2-9]{6}$/);
  assert.notEqual(sent.p_state.fen, 'hacked');
  assert.equal(res.body.room.you, 0);
  assert.equal(res.body.room.status, 'waiting');
  assert.ok(!JSON.stringify(res.body).includes(SECRET), 'secret never echoed');
  const bad = await run(rooms, { body: { action: 'create', game: 'poker' }, cookie: hostCookie });
  assert.equal(bad.statusCode, 400);
  assert.equal(fetchMock.calls.length, 1);
});

test('rooms: join validates the code shape before the database', async () => {
  fetchMock = mockFetch({ 'POST /rest/v1/rpc/game_room_join': ({ body }) => ({ status: 200, body: roomRow('sahmat', { code: body.p_code }) }) });
  const bad = await run(rooms, { body: { action: 'join', code: "x' or 1=1" }, cookie: guestCookie });
  assert.equal(bad.statusCode, 404);
  assert.equal(fetchMock.calls.length, 0);
  const ok = await run(rooms, { body: { action: 'join', code: ' abc234 ' }, cookie: guestCookie });
  assert.equal(ok.statusCode, 200);
  assert.equal(fetchMock.calls[0].body.p_code, 'ABC234');
  assert.equal(ok.body.room.you, 1);
});

test('rooms: a legal chess move is validated and saved with the read version', async () => {
  const row = roomRow('sahmat');
  fetchMock = mockFetch({
    'POST /rest/v1/rpc/game_room_get': () => ({ status: 200, body: row }),
    'POST /rest/v1/rpc/game_room_save': ({ body }) => ({ status: 200, body: { ...row, state: body.p_state, status: body.p_status, version: row.version + 1 } }),
  });
  const res = await run(rooms, { body: { action: 'move', id: ROOM_ID, version: 3, move: { type: 'move', uci: 'e2e4' } }, cookie: hostCookie });
  assert.equal(res.statusCode, 200);
  const save = fetchMock.calls[1].body;
  assert.equal(save.p_version, 3);
  assert.equal(save.p_status, 'playing');
  assert.deepEqual(save.p_state.moves, ['e4']);
  assert.equal(res.body.room.turn, 1);
  assert.equal(res.body.room.yourTurn, false);
});

test('rooms: wrong turn, illegal move and stale version never reach save', async () => {
  const row = roomRow('sahmat');
  fetchMock = mockFetch({ 'POST /rest/v1/rpc/game_room_get': () => ({ status: 200, body: row }) });
  const wrongTurn = await run(rooms, { body: { action: 'move', id: ROOM_ID, version: 3, move: { type: 'move', uci: 'e7e5' } }, cookie: guestCookie });
  assert.equal(wrongTurn.body.code, 'NOT_YOUR_TURN');
  const illegal = await run(rooms, { body: { action: 'move', id: ROOM_ID, version: 3, move: { type: 'move', uci: 'e2e5' } }, cookie: hostCookie });
  assert.equal(illegal.statusCode, 400);
  assert.equal(illegal.body.code, 'INVALID_MOVE');
  const garbage = await run(rooms, { body: { action: 'move', id: ROOM_ID, version: 3, move: 'e2e4' }, cookie: hostCookie });
  assert.equal(garbage.body.code, 'INVALID_MOVE');
  const stale = await run(rooms, { body: { action: 'move', id: ROOM_ID, version: 2, move: { type: 'move', uci: 'e2e4' } }, cookie: hostCookie });
  assert.equal(stale.body.code, 'VERSION_CONFLICT');
  assert.ok(fetchMock.calls.every((c) => !c.url.pathname.endsWith('game_room_save')));
});

test('rooms: domino view hides the opponent hand and the boneyard', async () => {
  const row = roomRow('domino');
  fetchMock = mockFetch({ 'POST /rest/v1/rpc/game_room_get': () => ({ status: 200, body: row }) });
  const res = await run(rooms, { method: 'GET', url: `/api/rooms?id=${ROOM_ID}`, cookie: guestCookie });
  assert.equal(res.statusCode, 200);
  const text = JSON.stringify(res.body);
  assert.deepEqual(res.body.room.state.hand, row.state.hands[1]);
  for (const tile of [...row.state.hands[0], ...row.state.boneyard]) {
    assert.ok(!text.includes(`"${tile}"`), `tile ${tile} leaked`);
  }
  assert.equal(res.body.room.state.opponentCount, 7);
});

test('rooms: sea battle — both place in any order, a view never shows the other fleet, a hit keeps the turn', async () => {
  let row = roomRow('deniz-doyusu');
  fetchMock = mockFetch({
    'POST /rest/v1/rpc/game_room_get': () => ({ status: 200, body: row }),
    'POST /rest/v1/rpc/game_room_save': ({ body }) => { row = { ...row, state: body.p_state, status: body.p_status, result: body.p_result ?? null, version: row.version + 1 }; return { status: 200, body: row }; },
  });
  const move = (cookie, m) => run(rooms, { body: { action: 'move', id: ROOM_ID, version: row.version, move: m }, cookie });
  const ship = (r, c, len) => ({ r, c, len, v: false });
  const fleet = [ship(0, 0, 4), ship(0, 5, 3), ship(2, 0, 3), ship(2, 4, 2), ship(2, 7, 2), ship(4, 0, 2), ship(4, 3, 1), ship(4, 5, 1), ship(4, 7, 1), ship(4, 9, 1)];

  const bad = await move(guestCookie, { type: 'place', ships: fleet.slice(1) });
  assert.equal(bad.body.code, 'INVALID_MOVE');
  const guest = await move(guestCookie, { type: 'place', ships: fleet });
  assert.equal(guest.statusCode, 200, 'the guest may be ready first');
  assert.equal(guest.body.room.turn, 0);
  const waiting = await run(rooms, { method: 'GET', url: `/api/rooms?id=${ROOM_ID}`, cookie: hostCookie });
  assert.ok(!JSON.stringify(waiting.body).includes('"len"'), 'the guest\'s ships are not sent to the host');
  await move(hostCookie, { type: 'place', ships: fleet });
  const first = row.state.turn;
  assert.ok(first === 0 || first === 1, 'the server draws who shoots first');
  const shooter = first === 0 ? hostCookie : guestCookie;
  const other = first === 0 ? guestCookie : hostCookie;
  assert.equal((await move(other, { type: 'fire', cell: 0 })).body.code, 'NOT_YOUR_TURN');
  const hit = await move(shooter, { type: 'fire', cell: 0 });
  assert.equal(hit.body.room.yourTurn, true, 'a hit: once more');
  assert.equal((await move(shooter, { type: 'fire', cell: 0 })).body.code, 'INVALID_MOVE', 'the same square twice');
  const miss = await move(shooter, { type: 'fire', cell: 99 });
  assert.equal(miss.body.room.yourTurn, false);
  const { fleet: own, ...rest } = miss.body.room.state;
  assert.deepEqual(own, fleet);
  assert.ok(!JSON.stringify(rest).includes('"len"'), 'a ship that is hit but not sunk stays hidden');
});

test('rooms: poll with the current version is a cheap no-change answer', async () => {
  fetchMock = mockFetch({ 'POST /rest/v1/rpc/game_room_get': () => ({ status: 200, body: roomRow('nerd') }) });
  const same = await run(rooms, { method: 'GET', url: `/api/rooms?id=${ROOM_ID}&v=3`, cookie: hostCookie });
  assert.deepEqual(same.body, { success: true, changed: false, version: 3 });
  const bad = await run(rooms, { method: 'GET', url: '/api/rooms?id=not-a-uuid', cookie: hostCookie });
  assert.equal(bad.statusCode, 404);
  assert.equal(fetchMock.calls.length, 1);
});

test('rooms: resign gives the opponent the win; claim needs an idle opponent', async () => {
  const row = roomRow('sahmat');
  const saves = [];
  fetchMock = mockFetch({
    'POST /rest/v1/rpc/game_room_get': () => ({ status: 200, body: row }),
    'POST /rest/v1/rpc/game_room_save': ({ body }) => { saves.push(body); return { status: 200, body: { ...row, status: body.p_status, result: body.p_result, version: 4 } }; },
  });
  const resign = await run(rooms, { body: { action: 'resign', id: ROOM_ID, version: 3 }, cookie: guestCookie });
  assert.equal(resign.statusCode, 200);
  assert.deepEqual(saves[0].p_result, { winner: 0, reason: 'resign', points: 1 });
  assert.equal(saves[0].p_status, 'finished');

  const early = await run(rooms, { body: { action: 'claim', id: ROOM_ID, version: 3 }, cookie: guestCookie });
  assert.equal(early.body.code, 'CLAIM_TOO_EARLY', 'white just moved recently');
  row.updated_at = new Date(Date.now() - 4 * 60 * 1000).toISOString();
  const late = await run(rooms, { body: { action: 'claim', id: ROOM_ID, version: 3 }, cookie: guestCookie });
  assert.equal(late.statusCode, 200);
  assert.deepEqual(saves[1].p_result, { winner: 1, reason: 'timeout', points: 1 });
  const own = await run(rooms, { body: { action: 'claim', id: ROOM_ID, version: 3 }, cookie: hostCookie });
  assert.equal(own.body.code, 'CLAIM_TOO_EARLY', 'cannot claim on your own turn');
});

test('rooms: a nərd game nobody moves in for 2 minutes is called off, even a late move', async () => {
  const row = roomRow('nerd', { updated_at: new Date(Date.now() - 2 * 60 * 1000 - 5000).toISOString() });
  const saves = [];
  fetchMock = mockFetch({
    'POST /rest/v1/rpc/game_room_get': () => ({ status: 200, body: row }),
    'POST /rest/v1/rpc/game_room_save': ({ body }) => {
      saves.push(body);
      return { status: 200, body: { ...row, state: body.p_state, status: body.p_status, result: body.p_result, version: 4, updated_at: new Date().toISOString() } };
    },
  });
  const poll = await run(rooms, { method: 'GET', url: `/api/rooms?id=${ROOM_ID}&v=3`, cookie: guestCookie });
  assert.equal(poll.statusCode, 200);
  assert.equal(poll.body.changed, true, 'the poll sees the game called off');
  assert.equal(poll.body.room.status, 'finished');
  assert.equal(saves[0].p_status, 'finished');
  assert.deepEqual(saves[0].p_result, { winner: null, reason: 'idle', idle: 0, points: 0 }, 'white was to move');
  assert.equal(poll.body.room.idleLeftMs, undefined, 'no clock on a finished game');

  const late = await run(rooms, { body: { action: 'move', id: ROOM_ID, version: 3, move: { type: 'roll' } }, cookie: hostCookie });
  assert.equal(late.statusCode, 200);
  assert.equal(late.body.room.status, 'finished');
  assert.deepEqual(saves[1].p_state, row.state, 'the late throw is not played');
  assert.equal(saves[1].p_result.reason, 'idle');
});

test('rooms: a lively nərd game reports the time left; chess has no move clock', async () => {
  const nerd = roomRow('nerd', { updated_at: new Date(Date.now() - 30 * 1000).toISOString() });
  const chess = roomRow('sahmat', { updated_at: new Date(Date.now() - 10 * 60 * 1000).toISOString() });
  let row = nerd;
  fetchMock = mockFetch({
    'POST /rest/v1/rpc/game_room_get': () => ({ status: 200, body: row }),
    'POST /rest/v1/rpc/game_room_save': () => { throw new Error('nothing should be saved'); },
  });
  const res = await run(rooms, { method: 'GET', url: `/api/rooms?id=${ROOM_ID}`, cookie: hostCookie });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.room.status, 'playing');
  assert.equal(res.body.room.idleLimitMs, 2 * 60 * 1000);
  assert.ok(res.body.room.idleLeftMs > 85 * 1000 && res.body.room.idleLeftMs <= 90 * 1000, `about 90 s left, got ${res.body.room.idleLeftMs}`);
  row = chess;
  const slow = await run(rooms, { method: 'GET', url: `/api/rooms?id=${ROOM_ID}`, cookie: hostCookie });
  assert.equal(slow.body.room.status, 'playing', 'a slow chess game is not called off');
  assert.equal(slow.body.room.idleLeftMs, undefined);
});

test('rooms: an outsider cannot call an idle game off', async () => {
  const row = roomRow('nerd', { updated_at: new Date(Date.now() - 5 * 60 * 1000).toISOString(), guest_id: '99999999-9999-4999-8999-999999999999' });
  fetchMock = mockFetch({
    'POST /rest/v1/rpc/game_room_get': () => ({ status: 200, body: row }),
    'POST /rest/v1/rpc/game_room_save': () => { throw new Error('an outsider must not save'); },
  });
  const res = await run(rooms, { method: 'GET', url: `/api/rooms?id=${ROOM_ID}`, cookie: guestCookie });
  assert.equal(res.statusCode, 404);
});

test('rooms: secret mismatch in the database → 503, logged without details', async () => {
  fetchMock = mockFetch({ 'POST /rest/v1/rpc/game_room_get': () => ({ status: 400, body: { code: 'P0001', message: 'SERVER_SECRET' } }) });
  const original = console.error;
  const logs = [];
  console.error = (...args) => logs.push(args.join(' '));
  try {
    const res = await run(rooms, { method: 'GET', url: `/api/rooms?id=${ROOM_ID}`, cookie: hostCookie });
    assert.equal(res.statusCode, 503);
    assert.equal(res.body.code, 'ONLINE_UNAVAILABLE');
  } finally {
    console.error = original;
  }
  assert.ok(logs.some((l) => l.includes('GAME_SERVER_SECRET mismatch')));
  assert.ok(logs.every((l) => !l.includes(SECRET)));
});

test('rooms: outsiders get 404 even if the database returned the room', async () => {
  const stranger = `supabase_access_token=${tokenFor('99999999-9999-4999-8999-999999999999')}`;
  fetchMock = mockFetch({ 'POST /rest/v1/rpc/game_room_get': () => ({ status: 200, body: roomRow('domino') }) });
  const res = await run(rooms, { method: 'GET', url: `/api/rooms?id=${ROOM_ID}`, cookie: stranger });
  assert.equal(res.statusCode, 404);
});

test('rooms: my rooms list', async () => {
  fetchMock = mockFetch({
    'POST /rest/v1/rpc/game_room_list': () => ({ status: 200, body: [{ id: ROOM_ID, code: 'ABC234', game: 'nerd', status: 'playing', updated_at: '2026-12-05T10:00:00Z', is_host: true, opponent: 'Qonaq' }] }),
  });
  const res = await run(rooms, { method: 'GET', url: '/api/rooms?list=1', cookie: hostCookie });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.rooms[0], { id: ROOM_ID, code: 'ABC234', game: 'nerd', status: 'playing', updatedAt: '2026-12-05T10:00:00Z', isHost: true, opponent: 'Qonaq' });
});

test('rooms: domino rule set is chosen at create and kept for a rematch; unknown sets fall back to 101', async () => {
  let created = null;
  const saves = [];
  fetchMock = mockFetch({
    'POST /rest/v1/rpc/game_room_create': ({ body }) => { created = body.p_state; return { status: 200, body: { ...roomRow('domino'), status: 'waiting', guest_id: null, state: body.p_state } }; },
    'POST /rest/v1/rpc/game_room_get': () => ({ status: 200, body: { ...roomRow('domino'), state: created, status: 'finished', result: { winner: 0 } } }),
    'POST /rest/v1/rpc/game_room_save': ({ body }) => { saves.push(body); return { status: 200, body: { ...roomRow('domino'), state: body.p_state, version: 4 } }; },
  });
  const res = await run(rooms, { body: { action: 'create', game: 'domino', variant: 'telefon' }, cookie: hostCookie });
  assert.equal(res.statusCode, 201);
  assert.equal(created.variant, 'telefon');
  assert.equal(res.body.room.state.variant, 'telefon');
  assert.equal(res.body.room.state.target, 365);
  const again = await run(rooms, { body: { action: 'rematch', id: ROOM_ID, version: 3 }, cookie: guestCookie });
  assert.equal(again.statusCode, 200);
  assert.equal(saves[0].p_state.variant, 'telefon', 'rematch keeps the rule set');
  await run(rooms, { body: { action: 'create', game: 'domino', variant: 'poker' }, cookie: hostCookie });
  assert.equal(created.variant, '101');
});
