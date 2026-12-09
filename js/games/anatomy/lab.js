// VAZEDGAME — Human Anatomy AZE: the lab.
//
// A room, the figure in it with its anatomy, its blood, and the tools a
// player uses on them: strike, fire, blast, throw things, build platforms,
// erase and heal. There is no DOM here: the game wires these tools to the
// pointer, and the tests drive them directly.

import { World } from './physics.js';
import { createBody } from './body.js';
import { createAnatomy } from './anatomy.js';
import { createBlood } from './blood.js';
import { SCENES } from './scenes.js';

export { SCENES };
export const SCENE_IDS = SCENES.map((s) => s.id);

/** Room sizes in metres: 16:10 for wide screens, 4:5 for phones. A scene may zoom out (a tall tower needs room). */
export const SIZES = { wide: { width: 9, height: 5.625 }, narrow: { width: 4.5, height: 5.625 } };

/** The figure's parts from back to front: far limbs, trunk and head, near limbs. */
export const LAYERS = [
  { far: true, parts: ['upperArmR', 'forearmR'] },
  { far: true, parts: ['thighR', 'shinR', 'footR'] },
  { far: false, parts: ['abdomen', 'chest', 'neck', 'head'] },
  { far: false, parts: ['thighL', 'shinL', 'footL'] },
  { far: false, parts: ['upperArmL', 'forearmL'] },
];
const FRONT_TO_BACK = LAYERS.flatMap((l) => l.parts).reverse();

// A strike: a tap lands a standard punch; a swipe hits harder the longer it is.
const STRIKE = { tap: 8, base: 4, perMetre: 10, max: 22, push: 0.5 };
// A thrown object leaves as fast as the drag was long.
const THROW = { perMetre: 6, max: 25 };
export const OBJECTS = {
  top: { name: 'Top', radius: 0.11, mass: 0.45, bounce: 0.55, friction: 0.5 },
  kure: { name: 'Kürə', radius: 0.12, mass: 8, bounce: 0.1, friction: 0.5 },
  qutu: { name: 'Qutu', w: 0.45, h: 0.45, mass: 12, bounce: 0.05, friction: 0.7 },
};
const BOX_SKIN = 0.02;
const MAX_OBJECTS = 24;
const MAX_PLATFORMS = 12;
const PLATFORM = { w: 1.2, h: 0.15, minW: 0.3, minH: 0.1 };
const SHOT_FROM_FRONT = 3; // a tap on the figure fires from this far in front of it, m
const MAX_WIDE = 12; // the widest a wide room stretches, m
// Blood. Blows from 9 m/s draw it, more and faster the harder they are (full at 19 m/s),
// more again when a bone breaks; it flies out of the blow, fanned out by `spread` radians.
const SPRAY = { from: 9, range: 10, base: 2, per: 16, broke: 6, speed: 1.5, speedPer: 2.5, spread: 1.1 };
// A shot spatters a little back out of the entry wound and sprays on out of the exit.
const SHOT_BLOOD = {
  entry: { count: 5, speed: 2, spread: 0.8 },
  exit: { count: 14, organ: 8, bone: 6, head: 10, speed: 6, spread: 0.35 },
};
// Open wounds drip, in drops a second at 72 beats a minute, and clot over `clot` seconds
// down to the share `least`.
const BLEED = { entry: 1.2, exit: 2, clot: 30, least: 0.2 };

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/**
 * A room for one scene. `screen` picks its shape; `aspect`, the width over the height of
 * the space it will be shown in, lets a wide room stretch to fill a short, wide screen.
 */
export function createLab({ scene = SCENE_IDS[0], screen = 'wide', aspect = 0, gravity = 9.81, random } = {}) {
  const def = SCENES.find((s) => s.id === scene) || SCENES[0];
  const size = SIZES[screen] || SIZES.wide;
  const zoom = def.zoom || 1;
  const width = size === SIZES.wide && aspect > 0 ? clamp(size.height * aspect, size.width, MAX_WIDE) : size.width;
  const world = new World({ width: width * zoom, height: size.height * zoom, gravity });
  const stand = def.build(world);
  const body = createBody(world, stand);
  const anatomy = createAnatomy(body, { world, random });
  const blood = createBlood(world, { random });

  function step(dt) {
    world.step(dt);
    anatomy.update(dt);
    spill();
    bleed(dt);
    blood.step(dt);
  }

  /** Blood from the blows the anatomy model felt: the harder, the more. */
  function spill() {
    for (const b of anatomy.takeBlows()) {
      if (b.v < SPRAY.from) continue;
      const k = Math.min(1, (b.v - SPRAY.from) / SPRAY.range);
      const out = b.dx || b.dy ? { x: b.dx, y: b.dy } : outward(b.part, b.x, b.y);
      blood.spray(b.x, b.y, out.x, out.y, {
        count: Math.round(SPRAY.base + SPRAY.per * k + (b.broke ? SPRAY.broke : 0)),
        speed: SPRAY.speed + SPRAY.speedPer * k,
        spread: SPRAY.spread,
      });
    }
  }

  /** Open wounds drip while the heart beats: faster as it races, less as they clot. */
  function bleed(dt) {
    const beat = anatomy.pulse() / 72;
    if (!blood.enabled || !(beat > 0) || !(dt > 0)) return;
    const now = anatomy.now();
    for (const part of body.parts) {
      let f = null;
      for (const m of anatomy.partState(part.id).marks) {
        if (m.kind !== 'hole') continue;
        f ||= body.frame(part);
        const p = markPoint(f, m);
        const clot = Math.max(BLEED.least, Math.exp(-(now - m.t) / BLEED.clot));
        blood.bleed(m, p.x, p.y, (m.exit ? BLEED.exit : BLEED.entry) * beat * clot, dt);
      }
    }
  }

  /** A shot spatters back out of each entry wound and sprays on out of each exit wound. */
  function shotBlood(shot, dx, dy) {
    const { entry, exit } = SHOT_BLOOD;
    for (const h of shot.hits) {
      if (h.entry) blood.spray(h.entry.x, h.entry.y, -dx, -dy, entry);
      if (!h.exit) continue;
      const count = exit.count + (h.organs.length ? exit.organ : 0) + (h.bone ? exit.bone : 0) + (h.part.id === 'head' ? exit.head : 0);
      blood.spray(h.exit.x, h.exit.y, dx, dy, { count, speed: exit.speed, spread: exit.spread });
    }
  }

  /** The body part under a point: the frontmost one that contains it, else the nearest within slop. */
  function pickPart(x, y, slop = 0.06) {
    let nearest = null;
    let best = slop;
    for (const id of FRONT_TO_BACK) {
      const part = body.part(id);
      const d = distToSegment(x, y, part.pa, part.pb) - part.r;
      if (d <= 0) return part;
      if (d <= best) { nearest = part; best = d; }
    }
    return nearest;
  }

  /**
   * Strikes a part: a swipe from `from` to `to` hits along the swipe, a tap
   * (to = null) pushes away from the side it lands on. Returns the blow.
   */
  function strike(part, from, to) {
    const c = closestOnAxis(part, from.x, from.y);
    const len = to ? Math.hypot(to.x - from.x, to.y - from.y) : 0;
    let dx;
    let dy;
    let speed;
    if (len > 0) {
      dx = (to.x - from.x) / len;
      dy = (to.y - from.y) / len;
      speed = clamp(STRIKE.base + len * STRIKE.perMetre, STRIKE.base, STRIKE.max);
    } else {
      dx = from.x < c.x - 1e-3 ? 1 : -1;
      dy = 0;
      speed = STRIKE.tap;
    }
    const x = c.x - dx * part.r;
    const y = c.y - dy * part.r;
    anatomy.hit(part, speed, x, y, dx, dy);
    for (const p of new Set([part.pa, part.pb])) world.addVelocity(p, dx * speed * STRIKE.push, dy * speed * STRIKE.push);
    spill();
    return { part, speed, x, y, dx, dy };
  }

  /**
   * Fires a round. A drag aims from `from` towards `to`; a tap on the figure
   * fires at that spot from in front of it; a tap elsewhere is a gun at that
   * spot aimed at the chest.
   */
  function fire(from, to, { slop = 0 } = {}) {
    let origin = { x: from.x, y: from.y };
    let dx;
    let dy;
    if (to && (to.x !== from.x || to.y !== from.y)) {
      dx = to.x - from.x;
      dy = to.y - from.y;
    } else if (pickPart(from.x, from.y, slop)) {
      origin = { x: Math.min(world.width - 0.01, from.x + SHOT_FROM_FRONT), y: from.y };
      dx = -1;
      dy = 0;
    } else {
      const c = centre(body.part('chest'));
      dx = c.x - from.x;
      dy = c.y - from.y;
    }
    const shot = anatomy.shoot(origin.x, origin.y, dx, dy);
    const len = Math.hypot(dx, dy) || 1;
    shotBlood(shot, dx / len, dy / len);
    return shot;
  }

  /** An explosion at (x, y): it pushes everything near, hurts the figure and may draw blood. */
  function blast(x, y) {
    const pushed = anatomy.blast(x, y);
    spill();
    return pushed;
  }

  /** Puts an object at `from`, thrown towards `to` if given; the oldest goes when there are too many. */
  function spawn(kind, from, to) {
    const def = OBJECTS[kind];
    const isBox = kind === 'qutu';
    const ex = isBox ? def.w / 2 + BOX_SKIN : def.radius;
    const ey = isBox ? def.h / 2 + BOX_SKIN : def.radius;
    let x = clamp(from.x, ex, world.width - ex);
    let y = clamp(from.y, ey, world.height - ey);
    // Never inside the room: lift it onto whatever it was dropped into.
    for (let i = 0; i < 4; i++) {
      const inside = world.rects.find((r) => x > r.x - ex && x < r.x + r.w + ex && y > r.y - ey && y < r.y + r.h + ey);
      if (!inside) break;
      y = Math.max(ey, inside.y - ey - 0.005);
    }
    const others = world.objects.filter((o) => o !== body.obj);
    if (others.length >= MAX_OBJECTS) world.removeObject(others[0]);
    const data = { kind, name: def.name };
    const obj = isBox
      ? world.addBox(x, y, def.w, def.h, def.mass, { data, friction: def.friction, bounce: def.bounce })
      : world.addBall(x, y, def.radius, def.mass, { data, friction: def.friction, bounce: def.bounce });
    if (to) {
      let vx = (to.x - from.x) * THROW.perMetre;
      let vy = (to.y - from.y) * THROW.perMetre;
      const v = Math.hypot(vx, vy);
      if (v > THROW.max) { vx *= THROW.max / v; vy *= THROW.max / v; }
      for (const p of obj.particles) world.setVelocity(p, vx, vy);
    }
    return obj;
  }

  /** Builds a platform over a drag, or a standard one at a tap; never on the figure. */
  function placePlatform(from, to) {
    let x0;
    let x1;
    let y0;
    let y1;
    if (to && (to.x !== from.x || to.y !== from.y)) {
      x0 = Math.min(from.x, to.x); x1 = Math.max(from.x, to.x);
      y0 = Math.min(from.y, to.y); y1 = Math.max(from.y, to.y);
      const grow = (lo, hi, min) => (hi - lo >= min ? [lo, hi] : [(lo + hi) / 2 - min / 2, (lo + hi) / 2 + min / 2]);
      [x0, x1] = grow(x0, x1, PLATFORM.minW);
      [y0, y1] = grow(y0, y1, PLATFORM.minH);
    } else {
      x0 = from.x - PLATFORM.w / 2; x1 = from.x + PLATFORM.w / 2;
      y0 = from.y - PLATFORM.h / 2; y1 = from.y + PLATFORM.h / 2;
    }
    x0 = Math.max(0, x0); x1 = Math.min(world.width, x1);
    y0 = Math.max(0, y0); y1 = Math.min(world.height, y1);
    if (x1 - x0 < 0.05 || y1 - y0 < 0.05) return null;
    if (body.parts.some((part) => capsuleTouchesRect(part, x0, y0, x1, y1, 0.03))) return null;
    const mine = world.rects.filter((r) => r.data.user);
    if (mine.length >= MAX_PLATFORMS) world.removeRect(mine[0]);
    return world.addRect(x0, y0, x1 - x0, y1 - y0, { user: true });
  }

  /** The thrown object under a point, if any. */
  function pickObject(x, y, slop = 0.06) {
    let best = null;
    let bestD = slop;
    for (const obj of world.objects) {
      if (obj === body.obj) continue;
      const d = obj.type === 'ball'
        ? Math.hypot(x - obj.particles[0].x, y - obj.particles[0].y) - obj.radius
        : polyDistance(x, y, obj.particles) - BOX_SKIN;
      if (d <= bestD) { best = obj; bestD = d; }
    }
    return best;
  }

  /** Removes the object, or else your own platform, under a point. The figure and the room stay. */
  function erase(x, y, slop = 0.06) {
    const obj = pickObject(x, y, slop);
    if (obj) {
      world.removeObject(obj);
      return { kind: 'object', obj };
    }
    for (let i = world.rects.length - 1; i >= 0; i--) {
      const r = world.rects[i];
      if (r.data.user && x >= r.x - slop && x <= r.x + r.w + slop && y >= r.y - slop && y <= r.y + r.h + slop) {
        world.removeRect(r);
        return { kind: 'platform', rect: r };
      }
    }
    return null;
  }

  /** Heals the part under a point. */
  function healAt(x, y, slop = 0.06) {
    const part = pickPart(x, y, slop);
    if (!part) return null;
    anatomy.healPart(part.id);
    return part;
  }

  return { world, body, anatomy, blood, scene: def, stand, step, pickPart, pickObject, strike, fire, blast, spawn, placePlatform, erase, healAt };
}

/** Where a mark on a part is now, from the part's frame: on its skin, a little in from the edge. */
export function markPoint(f, m) {
  const off = clamp(m.off, -0.8, 0.8);
  return { x: f.ox + f.ax * m.along * f.len + f.fx * off * f.r, y: f.oy + f.ay * m.along * f.len + f.fy * off * f.r };
}

/** The way out of a part at a point on it: from its axis through the point. */
function outward(part, x, y) {
  const c = closestOnAxis(part, x, y);
  const len = Math.hypot(x - c.x, y - c.y);
  return len > 1e-9 ? { x: (x - c.x) / len, y: (y - c.y) / len } : { x: 0, y: -1 };
}

function centre(part) {
  return { x: (part.pa.x + part.pb.x) / 2, y: (part.pa.y + part.pb.y) / 2 };
}

function closestOnAxis(part, x, y) {
  const a = part.pa;
  const b = part.pb;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 < 1e-12 ? 0 : clamp(((x - a.x) * dx + (y - a.y) * dy) / len2, 0, 1);
  return { x: a.x + dx * t, y: a.y + dy * t };
}

function distToSegment(x, y, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 < 1e-12 ? 0 : clamp(((x - a.x) * dx + (y - a.y) * dy) / len2, 0, 1);
  return Math.hypot(x - (a.x + dx * t), y - (a.y + dy * t));
}

function capsuleTouchesRect(part, x0, y0, x1, y1, margin) {
  const m = part.r + margin;
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const x = part.pa.x + (part.pb.x - part.pa.x) * t;
    const y = part.pa.y + (part.pb.y - part.pa.y) * t;
    if (x > x0 - m && x < x1 + m && y > y0 - m && y < y1 + m) return true;
  }
  return false;
}

/** Signed distance from a point to a convex polygon (negative inside), as the largest edge distance. */
function polyDistance(x, y, pts) {
  const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
  const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
  let worst = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    let nx = b.y - a.y;
    let ny = a.x - b.x;
    const l = Math.hypot(nx, ny) || 1;
    nx /= l; ny /= l;
    if ((cx - a.x) * nx + (cy - a.y) * ny > 0) { nx = -nx; ny = -ny; }
    worst = Math.max(worst, (x - a.x) * nx + (y - a.y) * ny);
  }
  return worst;
}
