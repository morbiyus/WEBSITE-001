// VAZEDGAME — online rooms end-to-end check (TEST project only).
//
// Runs against a running site (local dev server or a Preview) with three
// disposable accounts, plays a little of each game through /api/rooms and
// tries the obvious ways to cheat directly against Supabase.
//
//   BASE=http://localhost:3000 SB_URL=https://<test-ref>.supabase.co SB_KEY=<test key> \
//     node scripts/rooms-check.mjs
//
// Optional: EXTRA_HEADERS='{"x-vercel-trusted-oidc-idp-token":"..."}' for protected Previews.
// Refuses to run against the production project or site.
import * as nard from '../js/engines/nard.js';
import { chooseTurn } from '../js/engines/nard-ai.js';

const PRODUCTION_REF = 'nfjypyddttyzeviqezqi';
const { BASE, SB_URL, SB_KEY } = process.env;
if (!BASE || !SB_URL || !SB_KEY) { console.error('Set BASE, SB_URL and SB_KEY.'); process.exit(2); }
if (SB_URL.includes(PRODUCTION_REF) || /vazedgame\.vercel\.app/.test(BASE)) { console.error('Refusing to run against production.'); process.exit(2); }
const extra = process.env.EXTRA_HEADERS ? JSON.parse(process.env.EXTRA_HEADERS) : {};

const run = Date.now().toString(36);
const pw = 'R00m!' + Math.random().toString(36).slice(2) + 'Qz';
const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok, detail: typeof detail === 'string' ? detail : JSON.stringify(detail) });

class Player {
  constructor(tag) { this.tag = tag; this.cookies = {}; }
  get cookieHeader() { return Object.entries(this.cookies).map(([k, v]) => `${k}=${v}`).join('; '); }
  get token() { return this.cookies.supabase_access_token; }
  async req(method, path, body) {
    const res = await fetch(BASE + path, {
      method,
      headers: { ...extra, Accept: 'application/json', Origin: BASE, ...(body ? { 'Content-Type': 'application/json' } : {}), ...(this.token || this.cookies.supabase_refresh_token ? { Cookie: this.cookieHeader } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      redirect: 'manual',
    });
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(';');
      const i = pair.indexOf('=');
      const name = pair.slice(0, i);
      const value = pair.slice(i + 1);
      if (/Max-Age=0/i.test(c) && !/Path=\/api/.test(c)) continue; // legacy clears
      if (value) this.cookies[name] = value; else delete this.cookies[name];
    }
    let data = null;
    try { data = await res.json(); } catch { /* empty */ }
    return { status: res.status, data };
  }
  async register() {
    return this.req('POST', '/api/auth/register', { username: `Rm${this.tag}_${run}`.slice(0, 30), email: `vazed.selftest.rooms${this.tag}.${run}@example.com`, password: pw });
  }
  rooms(body) { return this.req('POST', '/api/rooms', body); }
}

async function supa(path, token, body) {
  const res = await fetch(SB_URL + path, {
    method: body ? 'POST' : 'GET',
    headers: { apikey: SB_KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch { /* empty */ }
  return { status: res.status, data };
}

const A = new Player('a'); const B = new Player('b'); const C = new Player('c');
for (const p of [A, B, C]) check(`register ${p.tag}`, (await p.register()).status === 201);

// ---------- chess ----------
let r = await A.rooms({ action: 'create', game: 'sahmat' });
check('host creates a chess room', r.status === 201 && /^[A-HJ-NP-Z2-9]{6}$/.test(r.data?.room?.code) && r.data.room.status === 'waiting', r.data?.room?.code);
let room = r.data.room;
r = await A.rooms({ action: 'move', id: room.id, version: room.version, move: { type: 'move', uci: 'e2e4' } });
check('no moves before a guest joins', r.status === 409, r.data?.code);
r = await B.rooms({ action: 'join', code: room.code.toLowerCase() });
check('guest joins by code (case-insensitive)', r.status === 200 && r.data.room.status === 'playing' && r.data.room.you === 1, r.data?.code);
room = r.data.room;
r = await C.rooms({ action: 'join', code: room.code });
check('third player cannot join a full room', r.status === 409 && r.data.code === 'ROOM_FULL', r.data?.code);
r = await C.req('GET', `/api/rooms?id=${room.id}`);
check('outsider cannot read the room', r.status === 404, r.status);
r = await B.rooms({ action: 'move', id: room.id, version: room.version, move: { type: 'move', uci: 'e7e5' } });
check('black cannot move first', r.status === 409 && r.data.code === 'NOT_YOUR_TURN', r.data?.code);
r = await A.rooms({ action: 'move', id: room.id, version: room.version, move: { type: 'move', uci: 'e2e5' } });
check('illegal move rejected', r.status === 400 && r.data.code === 'INVALID_MOVE', r.data?.code);
r = await A.rooms({ action: 'move', id: room.id, version: room.version, move: { type: 'move', uci: 'e2e4' } });
check('white plays e4', r.status === 200 && r.data.room.state.moves[0] === 'e4' && r.data.room.turn === 1, r.data?.room?.state?.moves);
const v1 = r.data.room.version;
r = await A.rooms({ action: 'move', id: room.id, version: room.version, move: { type: 'move', uci: 'd2d4' } });
check('stale version rejected', r.status === 409 && ['VERSION_CONFLICT', 'NOT_YOUR_TURN'].includes(r.data.code), r.data?.code);
r = await B.req('GET', `/api/rooms?id=${room.id}&v=${v1}`);
check('poll with current version is cheap (changed: false)', r.status === 200 && r.data.changed === false, r.data);
r = await B.req('GET', `/api/rooms?id=${room.id}&v=0`);
check('poll with old version returns the board', r.data.changed === true && r.data.room.yourTurn === true, r.data?.room?.turn);
r = await B.rooms({ action: 'claim', id: room.id, version: v1 });
check('cannot claim a win on your own turn', r.status === 409 && r.data.code === 'CLAIM_TOO_EARLY', r.data?.code);
r = await B.rooms({ action: 'resign', id: room.id, version: v1 });
check('resign ends the game for the opponent', r.data?.room?.status === 'finished' && r.data.room.result.winner === 0 && r.data.room.result.reason === 'resign', r.data?.room?.result);
r = await A.rooms({ action: 'rematch', id: room.id, version: r.data.room.version });
check('rematch restarts the room', r.data?.room?.status === 'playing' && r.data.room.state.moves.length === 0, r.data?.room?.status);

// ---------- nərd ----------
r = await A.rooms({ action: 'create', game: 'nerd' });
const nroom = r.data.room;
check('nərd: uzun nərd is the default, waiting for the opening throw', nroom.state.variant === 'uzun' && nroom.state.opening === true && nroom.state.dice.length === 0, nroom.state);
r = await B.rooms({ action: 'join', code: nroom.code });
let nr = r.data.room;
r = await B.rooms({ action: 'move', id: nr.id, version: nr.version, move: { type: 'roll' } });
check('nərd: only the host throws the opening dice', r.status === 409 && r.data.code === 'NOT_YOUR_TURN', r.data?.code);
for (let guard = 0; guard < 20 && nr.state.dice.length === 0; guard++) { // a tie is thrown again
  r = await (nr.turn === 0 ? A : B).rooms({ action: 'move', id: nr.id, version: nr.version, move: { type: 'roll' } });
  nr = r.data.room;
}
check('nərd: the server throws the dice when the player throws', Array.isArray(nr.state.dice) && nr.state.dice.length >= 2, nr.state.dice);
const mover = nr.turn === 0 ? A : B;
const other = nr.turn === 0 ? B : A;
const s = nard.deserialize(nr.state);
const turnMoves = chooseTurn(s, { randomness: 0 });
r = await other.rooms({ action: 'move', id: nr.id, version: nr.version, move: { type: 'turn', moves: turnMoves } });
check('nərd: opponent cannot play your dice', r.status === 409 && r.data.code === 'NOT_YOUR_TURN', r.data?.code);
r = await mover.rooms({ action: 'move', id: nr.id, version: nr.version, move: { type: 'turn', moves: turnMoves.slice(0, 1) } });
check('nərd: partial turn rejected', turnMoves.length < 2 || (r.status === 400 && r.data.code === 'INVALID_MOVE'), r.data?.code);
r = await mover.rooms({ action: 'move', id: nr.id, version: nr.version, move: { type: 'turn', moves: turnMoves } });
check('nərd: full legal turn accepted, the next player throws', r.status === 200 && r.data.room.turn !== nr.turn && r.data.room.state.dice.length === 0, r.data?.code || r.data?.room?.state?.dice);

// ---------- domino ----------
r = await A.rooms({ action: 'create', game: 'domino', variant: 'telefon' });
check('domino: Telefon rule set chosen at create', r.data?.room?.state?.variant === 'telefon' && r.data.room.state.target === 365, r.data?.room?.state?.variant);
const droom = r.data.room;
r = await B.rooms({ action: 'join', code: droom.code });
const dB = r.data.room;
r = await A.req('GET', `/api/rooms?id=${droom.id}`);
const dA = r.data.room;
const json = JSON.stringify(dA);
check('domino: each player sees 7 own tiles', dA.state.hand.length === 7 && dB.state.hand.length === 7);
check('domino: no hands or boneyard in the response', !/"hands"|"boneyard"/.test(json));
check('domino: opponent tiles never sent', dB.state.hand.every((t) => !dA.state.hand.includes(t)) && !dB.state.hand.some((t) => json.includes(`"${t}"`)));
const dTurn = dA.state.turn === 0 ? A : B;
const dView = dA.state.turn === 0 ? dA : dB;
check('domino: the opening tile is shown only to its holder', Boolean(dView.state.lead) && (dA.state.turn === 0 ? dB : dA).state.lead === null);
r = await dTurn.rooms({ action: 'move', id: droom.id, version: dA.version, move: { type: 'play', tile: dView.state.lead || dView.state.hand[0], side: 'left' } });
check('domino: leader opens with the required tile (a double becomes the Telefon house)', r.status === 200 && (r.data.room.state.chain.length === 1 || Boolean(r.data.room.state.house)), r.data?.code);

// ---------- direct attacks on Supabase (bypassing the API) ----------
const tok = A.token;
let d = await supa('/rest/v1/rpc/game_room_get', tok, { p_secret: null, p_id: room.id });
check('RPC without the server secret is refused', d.status >= 400 && d.data?.message === 'SERVER_SECRET', d.data?.message);
d = await supa('/rest/v1/rpc/game_room_get', tok, { p_secret: 'x'.repeat(48), p_id: room.id });
check('RPC with a wrong secret is refused', d.data?.message === 'SERVER_SECRET', d.data?.message);
d = await supa('/rest/v1/rpc/game_room_save', tok, { p_secret: 'guess', p_id: room.id, p_version: 0, p_state: {}, p_status: 'finished', p_result: { winner: 0 } });
check('cannot write a result directly', d.status >= 400, d.data?.message);
d = await supa('/rest/v1/game_rooms?select=*', tok);
check('table not readable through the API', d.status === 401 || d.status === 403, d.status);
d = await supa('/rest/v1/app_secrets?select=*', tok);
check('secrets table not reachable', d.status >= 400, d.status);

for (const x of results) console.log(`${x.ok ? 'PASS' : 'FAIL'}  ${x.name}  [${x.detail}]`);
console.log(`${results.filter((x) => x.ok).length}/${results.length} passed`);
console.log(`Cleanup (TEST SQL): delete from auth.users where email like 'vazed.selftest.rooms%.${run}@example.com';`);
process.exit(results.every((x) => x.ok) ? 0 : 1);
