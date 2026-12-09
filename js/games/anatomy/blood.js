// VAZEDGAME — Human Anatomy AZE: blood.
//
// Drops fly under the room's gravity and land as stains on the first solid
// they meet: the floor, a step, the tower, a platform you built, or the
// bottom of the room. Drops that land close together pool into one stain,
// up to a limit. A stain goes with the platform it was on. Wounds bleed
// drop by drop, at a rate the lab works out from the heartbeat. Switched
// off, there is no blood at all. No DOM here: the renderer draws what is in
// `drops` and `stains`.

export const BLOOD = {
  maxDrops: 600,   // drops in the air at once; the oldest go first
  maxStains: 260,
  maxPool: 0.4,    // m: the widest a pool grows
  spread: 3.4,     // a stain is this much wider than the drop that made it
  life: 12,        // s a drop may fly before it is let go
};
const INSIDE = 1e-4; // m: a drop this far inside a solid has landed on it

/** Blood for one room. `random` is a source of numbers in [0, 1), for repeatable tests. */
export function createBlood(world, { random = Math.random } = {}) {
  const drops = [];   // { x, y, vx, vy, r, age }
  const stains = [];  // { rect (null: the bottom of the room), side, x, y, r, born }
  const carry = new WeakMap();
  let on = true;
  let made = 0;
  let time = 0;

  function add(x, y, vx, vy, r) {
    drops.push({ x, y, vx, vy, r, age: 0 });
    if (drops.length > BLOOD.maxDrops) drops.shift();
    made++;
  }

  /** Sprays `count` drops from (x, y) along (dx, dy), fanned out by up to `spread` radians either side. */
  function spray(x, y, dx, dy, { count = 10, speed = 3, spread = 0.5 } = {}) {
    if (!on) return;
    const aim = dx || dy ? Math.atan2(dy, dx) : -Math.PI / 2;
    for (let i = 0; i < count; i++) {
      const a = aim + (random() * 2 - 1) * spread;
      const v = speed * (0.45 + 0.75 * random());
      add(x, y, Math.cos(a) * v, Math.sin(a) * v, 0.005 + 0.009 * random());
    }
  }

  /** A wound at (x, y) bleeding `rate` drops a second. `key` (the wound) keeps the part of a drop left over. */
  function bleed(key, x, y, rate, dt) {
    if (!on || !(rate > 0) || !(dt > 0)) return;
    let n = (carry.get(key) || 0) + rate * dt;
    for (; n >= 1; n -= 1) add(x, y, (random() - 0.5) * 0.2, 0, 0.005 + 0.004 * random());
    carry.set(key, n);
  }

  function step(dt) {
    if (!(dt > 0)) return;
    time += dt;
    if (stains.length) {
      const live = new Set(world.rects);
      for (let i = stains.length - 1; i >= 0; i--) if (stains[i].rect && !live.has(stains[i].rect)) stains.splice(i, 1);
    }
    const g = world.gravity;
    let kept = 0;
    for (const d of drops) {
      const x0 = d.x;
      const y0 = d.y;
      const vy0 = d.vy;
      d.age += dt;
      d.vy += g * dt;
      d.x += d.vx * dt;
      d.y += (vy0 + d.vy) * 0.5 * dt; // exact under constant gravity
      const hit = land(x0, y0, d.x, d.y);
      if (hit) {
        stain(hit, d.r);
        continue;
      }
      if (d.age > BLOOD.life || d.x < -0.5 || d.x > world.width + 0.5) continue;
      drops[kept++] = d;
    }
    drops.length = kept;
  }

  /** Where a drop moving from (x0, y0) to (x1, y1) first meets a solid, if it does. */
  function land(x0, y0, x1, y1) {
    let best = null;
    for (const r of world.rects) {
      if (x0 > r.x + INSIDE && x0 < r.x + r.w - INSIDE && y0 > r.y + INSIDE && y0 < r.y + r.h - INSIDE) {
        return nearestFace(r, x0, y0); // it started inside: it lands where it is
      }
      const e = enter(r, x0, y0, x1, y1);
      if (e && (!best || e.t < best.t)) best = { ...e, rect: r };
    }
    if (best) return onFace(best.rect, best.side, x0 + (x1 - x0) * best.t, y0 + (y1 - y0) * best.t);
    const bottom = world.height;
    if (y1 >= bottom) {
      const t = y0 >= bottom ? 0 : (bottom - y0) / (y1 - y0);
      return { rect: null, side: 'top', x: x0 + (x1 - x0) * t, y: bottom };
    }
    return null;
  }

  /** Lands a drop of radius `dropR`: a new stain, or more of the pool it fell into. */
  function stain(hit, dropR) {
    const r = dropR * BLOOD.spread;
    const flat = hit.side === 'top' || hit.side === 'bottom';
    const at = flat ? hit.x : hit.y;
    const pool = stains.find((s) => s.rect === hit.rect && s.side === hit.side
      && Math.abs((flat ? s.x : s.y) - at) < s.r * 0.9 + r * 0.5);
    if (pool) {
      // The pool creeps towards where the drop fell, by the share it adds.
      const share = (r * r) / (pool.r * pool.r + r * r);
      if (flat) pool.x += (hit.x - pool.x) * share;
      else pool.y += (hit.y - pool.y) * share;
      pool.r = Math.min(BLOOD.maxPool, Math.hypot(pool.r, r));
      pool.born = time; // fresh blood on top
      return;
    }
    stains.push({ rect: hit.rect, side: hit.side, x: hit.x, y: hit.y, r, born: time });
    if (stains.length > BLOOD.maxStains) stains.shift();
  }

  function clear() {
    drops.length = 0;
    stains.length = 0;
  }

  return {
    drops,
    stains,
    spray,
    bleed,
    step,
    clear,
    /** Drops made so far. */
    get made() { return made; },
    /** Seconds of blood time: when stains were made, for the renderer to dry them. */
    get time() { return time; },
    get enabled() { return on; },
    set enabled(value) {
      on = Boolean(value);
      if (!on) clear();
    },
  };
}

/**
 * When a segment from (x0, y0) to (x1, y1) enters a rect from outside:
 * { t, side } with t in [0, 1], or null.
 */
function enter(r, x0, y0, x1, y1) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  let t0 = 0;
  let t1 = 1;
  let side = null;
  if (dx === 0) {
    if (x0 < r.x || x0 > r.x + r.w) return null;
  } else {
    let ta = (r.x - x0) / dx;
    let tb = (r.x + r.w - x0) / dx;
    let sa = 'left';
    if (ta > tb) { [ta, tb] = [tb, ta]; sa = 'right'; }
    if (ta >= t0) { t0 = ta; side = sa; }
    t1 = Math.min(t1, tb);
  }
  if (dy === 0) {
    if (y0 < r.y || y0 > r.y + r.h) return null;
  } else {
    let ta = (r.y - y0) / dy;
    let tb = (r.y + r.h - y0) / dy;
    let sa = 'top';
    if (ta > tb) { [ta, tb] = [tb, ta]; sa = 'bottom'; }
    if (ta >= t0) { t0 = ta; side = sa; }
    t1 = Math.min(t1, tb);
  }
  return side && t0 <= t1 ? { t: t0, side } : null;
}

/** A point put exactly on one face of a rect. */
function onFace(r, side, x, y) {
  const cx = Math.min(r.x + r.w, Math.max(r.x, x));
  const cy = Math.min(r.y + r.h, Math.max(r.y, y));
  if (side === 'top') return { rect: r, side, x: cx, y: r.y };
  if (side === 'bottom') return { rect: r, side, x: cx, y: r.y + r.h };
  if (side === 'left') return { rect: r, side, x: r.x, y: cy };
  return { rect: r, side, x: r.x + r.w, y: cy };
}

/** The face of a rect nearest a point inside it. */
function nearestFace(r, x, y) {
  const faces = [['top', y - r.y], ['bottom', r.y + r.h - y], ['left', x - r.x], ['right', r.x + r.w - x]];
  let [side, d] = faces[0];
  for (const [s, e] of faces) if (e < d) { side = s; d = e; }
  return onFace(r, side, x, y);
}
