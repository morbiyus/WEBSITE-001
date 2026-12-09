// VAZEDGAME — Human Anatomy AZE: a small 2D physics engine.
//
// Verlet particles joined by sticks; joints with angle limits and pose
// springs; capsules (segments with a radius) and convex boxes that collide
// with each other and with static rectangles; raycasts for shots.
// Units: metres, seconds, kilograms. y points down, as on the screen.

export const SUBSTEP = 1 / 120;
const ITERATIONS = 8;
const MAX_SUBSTEPS = 8;
const AIR = 0.99995;      // share of velocity kept each substep
const MAX_SPEED = 60;     // m/s: a wild throw cannot leave the world
const BOX_SKIN = 0.02;    // collision radius around box corners and edges
const HIT_SPEED = 1.5;    // closing speed worth reporting, m/s
const BOUNCE_MIN = 1.2;   // slower landings never bounce, m/s
const GRAB_K = 0.35;      // share of the grab error removed per iteration
const EPS = 1e-9;

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

export function wrapAngle(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a <= -Math.PI) a += 2 * Math.PI;
  return a;
}

/** Closest points between segments p1q1 and p2q2 (Ericson, RTCD 5.1.9). */
export function closestSegSeg(p1x, p1y, q1x, q1y, p2x, p2y, q2x, q2y) {
  const d1x = q1x - p1x, d1y = q1y - p1y;
  const d2x = q2x - p2x, d2y = q2y - p2y;
  const rx = p1x - p2x, ry = p1y - p2y;
  const a = d1x * d1x + d1y * d1y;
  const e = d2x * d2x + d2y * d2y;
  const f = d2x * rx + d2y * ry;
  let s;
  let t;
  if (a <= EPS && e <= EPS) {
    s = 0; t = 0;
  } else if (a <= EPS) {
    s = 0; t = clamp(f / e, 0, 1);
  } else {
    const c = d1x * rx + d1y * ry;
    if (e <= EPS) {
      t = 0; s = clamp(-c / a, 0, 1);
    } else {
      const b = d1x * d2x + d1y * d2y;
      const denom = a * e - b * b;
      s = denom > EPS ? clamp((b * f - c * e) / denom, 0, 1) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); }
    }
  }
  return { s, t };
}

/** Parameter of the point on segment ab closest to (x, y). */
function segParam(ax, ay, bx, by, x, y) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  return len2 <= EPS ? 0 : clamp(((x - ax) * dx + (y - ay) * dy) / len2, 0, 1);
}

/** Ray against a circle: [tIn, tOut] or null. (dx, dy) is a unit vector. */
function rayCircle(ox, oy, dx, dy, cx, cy, r) {
  const fx = ox - cx, fy = oy - cy;
  const b = fx * dx + fy * dy;
  const c = fx * fx + fy * fy - r * r;
  const disc = b * b - c;
  if (disc < 0) return null;
  const sq = Math.sqrt(disc);
  return [-b - sq, -b + sq];
}

/** Ray against a capsule (stadium); convex, so the parts' spans join up. */
function rayCapsule(ox, oy, dx, dy, ax, ay, bx, by, r) {
  let tIn = Infinity;
  let tOut = -Infinity;
  const take = (span) => {
    if (!span) return;
    if (span[0] < tIn) tIn = span[0];
    if (span[1] > tOut) tOut = span[1];
  };
  take(rayCircle(ox, oy, dx, dy, ax, ay, r));
  const len = Math.hypot(bx - ax, by - ay);
  if (len > EPS) {
    take(rayCircle(ox, oy, dx, dy, bx, by, r));
    const ux = (bx - ax) / len, uy = (by - ay) / len;
    const lu = (ox - ax) * ux + (oy - ay) * uy;
    const lv = (ox - ax) * -uy + (oy - ay) * ux;
    const du = dx * ux + dy * uy;
    const dv = dx * -uy + dy * ux;
    let lo = -Infinity;
    let hi = Infinity;
    const slab = (o, d, min, max) => {
      if (Math.abs(d) < EPS) return o >= min && o <= max;
      let t1 = (min - o) / d;
      let t2 = (max - o) / d;
      if (t1 > t2) [t1, t2] = [t2, t1];
      lo = Math.max(lo, t1);
      hi = Math.min(hi, t2);
      return lo <= hi;
    };
    if (slab(lu, du, 0, len) && slab(lv, dv, -r, r)) take([lo, hi]);
  }
  return tIn <= tOut ? [tIn, tOut] : null;
}

/** Ray against an axis-aligned box: { tIn, tOut, nx, ny } or null. */
function rayBox(ox, oy, dx, dy, x0, y0, x1, y1) {
  let tIn = -Infinity;
  let tOut = Infinity;
  let nx = 0;
  let ny = 0;
  if (Math.abs(dx) < EPS) {
    if (ox < x0 || ox > x1) return null;
  } else {
    const t1 = (x0 - ox) / dx;
    const t2 = (x1 - ox) / dx;
    const near = Math.min(t1, t2);
    if (near > tIn) { tIn = near; nx = dx > 0 ? -1 : 1; ny = 0; }
    tOut = Math.min(tOut, Math.max(t1, t2));
  }
  if (Math.abs(dy) < EPS) {
    if (oy < y0 || oy > y1) return null;
  } else {
    const t1 = (y0 - oy) / dy;
    const t2 = (y1 - oy) / dy;
    const near = Math.min(t1, t2);
    if (near > tIn) { tIn = near; nx = 0; ny = dy > 0 ? -1 : 1; }
    tOut = Math.min(tOut, Math.max(t1, t2));
  }
  return tIn <= tOut ? { tIn, tOut, nx, ny } : null;
}

function polyArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    a += p.x * q.y - q.x * p.y;
  }
  return a / 2;
}

/** Outward unit normals and signed distances of a point to each edge line. */
function polyEdges(poly) {
  const pts = poly.particles;
  const sign = polyArea(pts) >= 0 ? 1 : -1;
  const edges = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const ex = b.x - a.x, ey = b.y - a.y;
    const len = Math.hypot(ex, ey) || EPS;
    edges.push({ a, b, ex, ey, len, nx: (sign * ey) / len, ny: (sign * -ex) / len });
  }
  return edges;
}

/**
 * Where a circle (x, y, r) touches a box polygon inflated by its skin:
 * { nx, ny, depth, a, b, t } with the normal pointing out of the polygon, or
 * null when they do not touch.
 */
function circlePoly(x, y, r, poly) {
  const edges = polyEdges(poly);
  const reach = r + poly.skin;
  let inside = true;
  let best = null;
  for (const e of edges) {
    const sd = (x - e.a.x) * e.nx + (y - e.a.y) * e.ny;
    if (sd > 0) inside = false;
    if (!best || sd > best.sd) best = { e, sd };
  }
  if (inside) {
    const { e, sd } = best;
    return { nx: e.nx, ny: e.ny, depth: reach - sd, a: e.a, b: e.b, t: segParam(e.a.x, e.a.y, e.b.x, e.b.y, x, y) };
  }
  let near = null;
  for (const e of edges) {
    const t = segParam(e.a.x, e.a.y, e.b.x, e.b.y, x, y);
    const cx = e.a.x + e.ex * t, cy = e.a.y + e.ey * t;
    const d = Math.hypot(x - cx, y - cy);
    if (!near || d < near.d) near = { e, t, d, cx, cy };
  }
  if (near.d >= reach) return null;
  const nx = near.d > EPS ? (x - near.cx) / near.d : near.e.nx;
  const ny = near.d > EPS ? (y - near.cy) / near.d : near.e.ny;
  return { nx, ny, depth: reach - near.d, a: near.e.a, b: near.e.b, t: near.t };
}

function boundsOf(shape) {
  if (shape.kind === 'capsule') {
    const { a, b, r } = shape;
    return [Math.min(a.x, b.x) - r, Math.min(a.y, b.y) - r, Math.max(a.x, b.x) + r, Math.max(a.y, b.y) + r];
  }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of shape.particles) {
    if (p.x < x0) x0 = p.x;
    if (p.y < y0) y0 = p.y;
    if (p.x > x1) x1 = p.x;
    if (p.y > y1) y1 = p.y;
  }
  return [x0 - shape.skin, y0 - shape.skin, x1 + shape.skin, y1 + shape.skin];
}

const overlaps = (A, B) => A[0] <= B[2] && B[0] <= A[2] && A[1] <= B[3] && B[1] <= A[3];

export class World {
  constructor({ width, height, gravity = 9.81 }) {
    this.width = width;
    this.height = height;
    this.gravity = gravity;
    this.particles = [];
    this.sticks = [];
    this.joints = [];
    this.capsules = [];
    this.polys = [];
    this.rects = [];
    this.objects = [];
    this.hits = [];
    this.grabbed = null;
    this.time = 0;
    this.acc = 0;
    this.nextId = 1;
    this.contacts = [];
    this.pairSeen = new Set();
    this.hitIndex = new Map();
    this.controllers = [];
  }

  // ---------- building ----------

  addParticle(x, y, { mass = 1, radius = 0, friction = 0.6, bounce = 0, owner = null } = {}) {
    const p = {
      x, y, px: x, py: y, vx0: 0, vy0: 0,
      mass, im: mass === Infinity || !(mass > 0) ? 0 : 1 / mass,
      r: radius, friction, bounce, owner,
      impact: 0, inx: 0, iny: 0, contact: false, nx: 0, ny: 0, touch: false, tny: 0,
    };
    this.particles.push(p);
    return p;
  }

  addStick(a, b, { stiffness = 1, length } = {}) {
    const stick = { a, b, len: length === undefined ? Math.hypot(b.x - a.x, b.y - a.y) : length, k: stiffness };
    this.sticks.push(stick);
    return stick;
  }

  /**
   * A joint at b between the segments a-b and b-c. Its angle is the turn
   * from (b - a) to (c - b), or from (a - b) with flip; positive turns are
   * clockwise on screen. Limits always hold; a pose spring (k > 0) pulls the
   * angle towards target.
   */
  addJoint({ a, b, c, flip = false, min = -Math.PI, max = Math.PI, target = 0, k = 0, name = '' }) {
    const joint = { a, b, c, flip, min, max, target, k, name };
    this.joints.push(joint);
    return joint;
  }

  addCapsule(a, b, r, data = {}, group = null) {
    const capsule = { kind: 'capsule', id: this.nextId++, a, b, r, data, group };
    this.capsules.push(capsule);
    return capsule;
  }

  addRect(x, y, w, h, data = {}) {
    const rect = { kind: 'rect', id: this.nextId++, x, y, w, h, data };
    this.rects.push(rect);
    return rect;
  }

  removeRect(rect) {
    this.rects = this.rects.filter((r) => r !== rect);
  }

  /** Registers a group of particles and shapes that can be removed together. */
  track(obj) {
    obj.id = obj.id || this.nextId++;
    obj.particles = obj.particles || [];
    obj.sticks = obj.sticks || [];
    obj.joints = obj.joints || [];
    obj.capsules = obj.capsules || [];
    obj.polys = obj.polys || [];
    this.objects.push(obj);
    return obj;
  }

  addBall(x, y, radius, mass, { data = {}, friction = 0.5, bounce = 0.25 } = {}) {
    const group = this.nextId++;
    const p = this.addParticle(x, y, { mass, radius, friction, bounce });
    const capsule = this.addCapsule(p, p, radius, data, group);
    return this.track({ id: group, type: 'ball', particles: [p], capsules: [capsule], capsule, radius, mass, data });
  }

  addBox(cx, cy, w, h, mass, { data = {}, friction = 0.7, bounce = 0.05 } = {}) {
    const group = this.nextId++;
    const corner = (x, y) => this.addParticle(x, y, { mass: mass / 4, radius: BOX_SKIN, friction, bounce });
    const pts = [
      corner(cx - w / 2, cy - h / 2), corner(cx + w / 2, cy - h / 2),
      corner(cx + w / 2, cy + h / 2), corner(cx - w / 2, cy + h / 2),
    ];
    const sticks = [
      this.addStick(pts[0], pts[1]), this.addStick(pts[1], pts[2]), this.addStick(pts[2], pts[3]),
      this.addStick(pts[3], pts[0]), this.addStick(pts[0], pts[2]), this.addStick(pts[1], pts[3]),
    ];
    const poly = { kind: 'poly', id: this.nextId++, particles: pts, skin: BOX_SKIN, data, group };
    this.polys.push(poly);
    return this.track({ id: group, type: 'box', particles: pts, sticks, polys: [poly], poly, radius: BOX_SKIN, w, h, mass, data });
  }

  removeObject(obj) {
    const parts = new Set(obj.particles);
    const sticks = new Set(obj.sticks);
    const joints = new Set(obj.joints);
    const capsules = new Set(obj.capsules);
    const polys = new Set(obj.polys);
    this.particles = this.particles.filter((p) => !parts.has(p));
    this.sticks = this.sticks.filter((s) => !sticks.has(s) && !parts.has(s.a) && !parts.has(s.b));
    this.joints = this.joints.filter((j) => !joints.has(j) && !parts.has(j.a) && !parts.has(j.b) && !parts.has(j.c));
    this.capsules = this.capsules.filter((c) => !capsules.has(c));
    this.polys = this.polys.filter((p) => !polys.has(p));
    this.objects = this.objects.filter((o) => o !== obj);
    this.hits = this.hits.filter((h) => !capsules.has(h.a) && !capsules.has(h.b) && !polys.has(h.a) && !polys.has(h.b));
    this.hitIndex.clear();
    this.hits.forEach((h, i) => this.hitIndex.set(h.key, i));
    if (this.grabbed && (parts.has(this.grabbed.a) || parts.has(this.grabbed.b))) this.grabbed = null;
  }

  // ---------- velocities ----------

  velocity(p) {
    return { x: (p.x - p.px) / SUBSTEP, y: (p.y - p.py) / SUBSTEP };
  }

  setVelocity(p, vx, vy) {
    p.px = p.x - vx * SUBSTEP;
    p.py = p.y - vy * SUBSTEP;
  }

  addVelocity(p, vx, vy) {
    p.px -= vx * SUBSTEP;
    p.py -= vy * SUBSTEP;
  }

  angleOf(j) {
    const ux = j.flip ? j.a.x - j.b.x : j.b.x - j.a.x;
    const uy = j.flip ? j.a.y - j.b.y : j.b.y - j.a.y;
    const vx = j.c.x - j.b.x;
    const vy = j.c.y - j.b.y;
    return Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  }

  clearImpacts() {
    for (const p of this.particles) p.impact = 0;
    this.hits = [];
    this.hitIndex.clear();
  }

  // ---------- stepping ----------

  /** Advances by dt seconds in fixed substeps; returns how many ran. */
  step(dt) {
    this.acc = Math.min(this.acc + dt, SUBSTEP * MAX_SUBSTEPS);
    const n = Math.floor(this.acc / SUBSTEP + 1e-6);
    if (!n) return 0;
    const G = this.grabbed;
    for (let i = 0; i < n; i++) {
      if (G && this.grabbed === G) {
        const f = (i + 1) / n;
        G.cx = G.fx + (G.tx - G.fx) * f;
        G.cy = G.fy + (G.ty - G.fy) * f;
      }
      this.tick();
    }
    if (G) { G.fx = G.tx; G.fy = G.ty; }
    this.acc -= n * SUBSTEP;
    return n;
  }

  /** One fixed substep. Controllers run first and see last substep's contacts. */
  tick() {
    const h = SUBSTEP;
    const g = this.gravity * h * h;
    for (const control of this.controllers) control(h);
    for (const p of this.particles) {
      p.contact = false;
      p.touch = false;
      p.tny = 0;
      if (p.im === 0) {
        p.px = p.x; p.py = p.y; p.vx0 = 0; p.vy0 = 0;
        continue;
      }
      const vx = (p.x - p.px) * AIR;
      const vy = (p.y - p.py) * AIR + g;
      p.vx0 = vx / h;
      p.vy0 = vy / h;
      p.px = p.x;
      p.py = p.y;
      p.x += vx;
      p.y += vy;
    }
    this.contacts.length = 0;
    this.pairSeen.clear();
    for (let it = 0; it < ITERATIONS; it++) {
      if (this.grabbed) this.solveGrab();
      for (const s of this.sticks) this.solveStick(s);
      for (const j of this.joints) this.solveJoint(j);
      this.collideShapes();
      for (const p of this.particles) if (p.im > 0) this.collideStatic(p);
    }
    this.velocityPass();
    this.time += h;
  }

  solveStick(s) {
    const { a, b } = s;
    const w = a.im + b.im;
    if (w === 0) return;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.hypot(dx, dy) || EPS;
    const diff = ((d - s.len) / (d * w)) * s.k;
    a.x += dx * diff * a.im; a.y += dy * diff * a.im;
    b.x -= dx * diff * b.im; b.y -= dy * diff * b.im;
  }

  /**
   * Turns the joint by delta without changing its segments' lengths: c turns
   * about b one way and a the other, shared by their moments of inertia.
   * Muscles are internal forces, so when nothing in the joint is pinned the
   * three particles are then shifted and turned together, as one rigid
   * piece, to give back exactly the momentum and the spin the turn added.
   * Without that a body could crawl along the floor or spin itself in the
   * air with its own muscles.
   */
  turnJoint(j, delta) {
    const { a, b, c } = j;
    if (delta === 0 || (a.im === 0 && c.im === 0)) return;
    const Ia = a.im === 0 ? Infinity : ((a.x - b.x) ** 2 + (a.y - b.y) ** 2) / a.im;
    const Ic = c.im === 0 ? Infinity : ((c.x - b.x) ** 2 + (c.y - b.y) ** 2) / c.im;
    let fc;
    if (Ia === Infinity) fc = 1;
    else if (Ic === Infinity) fc = 0;
    else if (Ia + Ic < EPS) return;
    else fc = Ia / (Ia + Ic);
    const pts = [a, b, c];
    const x0 = [a.x, b.x, c.x];
    const y0 = [a.y, b.y, c.y];
    rotateAbout(c, b.x, b.y, delta * fc);
    rotateAbout(a, b.x, b.y, -delta * (1 - fc));
    if (a.im === 0 || b.im === 0 || c.im === 0) return;

    // Momentum: shift all three back by the mass-weighted displacement.
    let M = 0;
    let sx = 0;
    let sy = 0;
    for (let i = 0; i < 3; i++) {
      const m = 1 / pts[i].im;
      M += m;
      sx += m * (pts[i].x - x0[i]);
      sy += m * (pts[i].y - y0[i]);
    }
    sx /= M; sy /= M;
    let rx = 0;
    let ry = 0;
    for (const p of pts) {
      p.x -= sx; p.y -= sy;
      rx += p.x / p.im; ry += p.y / p.im;
    }
    rx /= M; ry /= M;

    // Spin: a Verlet particle's angular momentum is m·(previous × current
    // position)/h, so the turn added L = Σ m·q×Δ (q and u are the previous
    // and current positions about the centre of mass). Turning all three by
    // psi about it changes that by A·(cos psi − 1) + B·sin psi.
    let L = 0;
    let A = 0;
    let B = 0;
    for (let i = 0; i < 3; i++) {
      const p = pts[i];
      const m = 1 / p.im;
      const qx = p.px - rx, qy = p.py - ry;
      const ux = p.x - rx, uy = p.y - ry;
      L += m * (qx * (p.y - y0[i]) - qy * (p.x - x0[i]));
      A += m * (qx * uy - qy * ux);
      B += m * (qx * ux + qy * uy);
    }
    const rho = Math.hypot(A, B);
    if (rho < EPS || Math.abs(L) < 1e-15) return;
    const psi = Math.asin(clamp((A - L) / rho, -1, 1)) - Math.atan2(A, B);
    for (const p of pts) rotateAbout(p, rx, ry, psi);
  }

  solveJoint(j) {
    let ang = this.angleOf(j);
    if (ang < j.min || ang > j.max) {
      const toMin = wrapAngle(j.min - ang);
      const toMax = wrapAngle(j.max - ang);
      const fix = Math.abs(toMin) < Math.abs(toMax) ? toMin : toMax;
      this.turnJoint(j, fix);
      ang += fix;
    }
    if (j.k > 0) this.turnJoint(j, wrapAngle(j.target - ang) * j.k);
  }

  solveGrab() {
    const G = this.grabbed;
    const { a, b, s } = G;
    const w = (1 - s) * (1 - s) * a.im + s * s * b.im;
    if (w < EPS) return;
    const ex = G.cx - (a.x + (b.x - a.x) * s);
    const ey = G.cy - (a.y + (b.y - a.y) * s);
    const k = GRAB_K / w;
    if (a === b) {
      a.x += ex * k * a.im; a.y += ey * k * a.im;
      return;
    }
    a.x += ex * k * (1 - s) * a.im; a.y += ey * k * (1 - s) * a.im;
    b.x += ex * k * s * b.im; b.y += ey * k * s * b.im;
  }

  // ---------- collisions ----------

  collideStatic(p) {
    const r = p.r;
    for (const R of this.rects) {
      const x0 = R.x - r, x1 = R.x + R.w + r, y0 = R.y - r, y1 = R.y + R.h + r;
      const inside = p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1;
      const wasInside = p.px > x0 && p.px < x1 && p.py > y0 && p.py < y1;
      if (!wasInside) {
        const mx = p.x - p.px;
        const my = p.y - p.py;
        const len = Math.hypot(mx, my);
        if (len < EPS) continue;
        const hit = rayBox(p.px, p.py, mx / len, my / len, x0, y0, x1, y1);
        if (!hit || hit.tIn < -1e-9 || hit.tIn > len) continue;
        if (hit.nx === 0 && hit.ny === 0) continue;
        const depth = hit.nx !== 0
          ? (hit.nx < 0 ? p.x - x0 : x1 - p.x)
          : (hit.ny < 0 ? p.y - y0 : y1 - p.y);
        if (depth > 0) this.pushStatic(p, hit.nx, hit.ny, depth);
      } else if (inside) {
        const pens = [[p.x - x0, -1, 0], [x1 - p.x, 1, 0], [p.y - y0, 0, -1], [y1 - p.y, 0, 1]];
        pens.sort((m, n) => m[0] - n[0]);
        const [depth, nx, ny] = pens[0];
        this.pushStatic(p, nx, ny, depth);
      }
    }
    if (p.y + r > this.height) this.pushStatic(p, 0, -1, p.y + r - this.height);
    if (p.y - r < 0) this.pushStatic(p, 0, 1, r - p.y);
    if (p.x - r < 0) this.pushStatic(p, 1, 0, r - p.x);
    if (p.x + r > this.width) this.pushStatic(p, -1, 0, p.x + r - this.width);
  }

  /**
   * Pushes a particle out of static geometry along n. Friction acts here,
   * on positions: each push may undo up to friction × depth of the slide
   * made this substep (Coulomb, since the pushes add up to the normal
   * impulse). Friction applied only to velocities would let the solver's own
   * corrections walk a resting body across the floor.
   */
  pushStatic(p, nx, ny, depth) {
    p.x += nx * depth; p.y += ny * depth;
    p.px += nx * depth; p.py += ny * depth;
    const dx = p.x - p.px;
    const dy = p.y - p.py;
    const dn = dx * nx + dy * ny;
    const tx = dx - dn * nx;
    const ty = dy - dn * ny;
    const tl = Math.hypot(tx, ty);
    if (tl > EPS) {
      const f = Math.min(1, (p.friction * depth) / tl);
      p.x -= tx * f; p.y -= ty * f;
    }
    if (!p.contact) {
      const speed = -(p.vx0 * nx + p.vy0 * ny);
      if (speed > p.impact) { p.impact = speed; p.inx = nx; p.iny = ny; }
    }
    p.contact = true;
    p.nx = nx;
    p.ny = ny;
    p.touch = true;
    if (ny < p.tny) p.tny = ny;
  }

  collideShapes() {
    const caps = this.capsules;
    const polys = this.polys;
    const cb = caps.map(boundsOf);
    const pb = polys.map(boundsOf);
    for (let i = 0; i < caps.length; i++) {
      const A = caps[i];
      for (let j = i + 1; j < caps.length; j++) {
        const B = caps[j];
        if (A.group !== null && A.group === B.group) continue;
        if (overlaps(cb[i], cb[j])) this.capsuleCapsule(A, B);
      }
      for (let j = 0; j < polys.length; j++) {
        const P = polys[j];
        if (A.group !== null && A.group === P.group) continue;
        if (overlaps(cb[i], pb[j])) this.capsulePoly(A, P);
      }
    }
    for (let i = 0; i < polys.length; i++) {
      for (let j = i + 1; j < polys.length; j++) {
        if (overlaps(pb[i], pb[j])) this.polyPoly(polys[i], polys[j]);
      }
    }
  }

  capsuleCapsule(A, B) {
    const { s, t } = closestSegSeg(A.a.x, A.a.y, A.b.x, A.b.y, B.a.x, B.a.y, B.b.x, B.b.y);
    const ax = A.a.x + (A.b.x - A.a.x) * s, ay = A.a.y + (A.b.y - A.a.y) * s;
    const bx = B.a.x + (B.b.x - B.a.x) * t, by = B.a.y + (B.b.y - B.a.y) * t;
    let dx = ax - bx;
    let dy = ay - by;
    const d = Math.hypot(dx, dy);
    const reach = A.r + B.r;
    if (d >= reach) return;
    if (d > EPS) { dx /= d; dy /= d; } else { dx = 0; dy = -1; }
    this.resolve(A, B, sideOf(A.a, A.b, s), sideOf(B.a, B.b, t), dx, dy, reach - d, ax - dx * A.r, ay - dy * A.r);
  }

  capsulePoly(C, P) {
    const ends = C.a === C.b ? [[C.a, 0]] : [[C.a, 0], [C.b, 1]];
    for (const [end] of ends) {
      const hit = circlePoly(end.x, end.y, C.r, P);
      if (hit) this.resolve(C, P, [[end, 1]], sideOf(hit.a, hit.b, hit.t), hit.nx, hit.ny, hit.depth, end.x - hit.nx * C.r, end.y - hit.ny * C.r);
    }
    for (const corner of P.particles) {
      const s = segParam(C.a.x, C.a.y, C.b.x, C.b.y, corner.x, corner.y);
      const cx = C.a.x + (C.b.x - C.a.x) * s;
      const cy = C.a.y + (C.b.y - C.a.y) * s;
      let dx = cx - corner.x;
      let dy = cy - corner.y;
      const d = Math.hypot(dx, dy);
      const reach = C.r + P.skin;
      if (d >= reach) continue;
      if (d > EPS) { dx /= d; dy /= d; } else { dx = 0; dy = -1; }
      this.resolve(C, P, sideOf(C.a, C.b, s), [[corner, 1]], dx, dy, reach - d, corner.x, corner.y);
    }
  }

  polyPoly(P, Q) {
    for (const [X, Y] of [[P, Q], [Q, P]]) {
      for (const corner of X.particles) {
        const hit = circlePoly(corner.x, corner.y, X.skin, Y);
        if (hit) this.resolve(X, Y, [[corner, 1]], sideOf(hit.a, hit.b, hit.t), hit.nx, hit.ny, hit.depth, corner.x, corner.y);
      }
    }
  }

  /**
   * Separates two shapes along n (pointing from B to A) by depth. Points on
   * each side are [particle, weight] pairs. Positions and previous
   * positions move together, so a push never adds speed; the velocity pass
   * then removes the closing speed.
   */
  resolve(A, B, sideA, sideB, nx, ny, depth, x, y) {
    let wA = 0;
    let wB = 0;
    for (const [p, w] of sideA) wA += w * w * p.im;
    for (const [p, w] of sideB) wB += w * w * p.im;
    const W = wA + wB;
    if (W < EPS) return;
    const lam = depth / W;
    for (const [p, w] of sideA) {
      const k = lam * w * p.im;
      p.x += nx * k; p.y += ny * k; p.px += nx * k; p.py += ny * k;
      if (w > 0.25) { p.touch = true; if (ny < p.tny) p.tny = ny; }
    }
    for (const [p, w] of sideB) {
      const k = lam * w * p.im;
      p.x -= nx * k; p.y -= ny * k; p.px -= nx * k; p.py -= ny * k;
      if (w > 0.25) { p.touch = true; if (-ny < p.tny) p.tny = -ny; }
    }
    const key = A.id < B.id ? A.id * 1e6 + B.id : B.id * 1e6 + A.id;
    if (this.pairSeen.has(key)) return;
    this.pairSeen.add(key);
    this.contacts.push({ sideA, sideB, nx, ny, W });
    let vx = 0;
    let vy = 0;
    for (const [p, w] of sideA) { vx += p.vx0 * w; vy += p.vy0 * w; }
    for (const [p, w] of sideB) { vx -= p.vx0 * w; vy -= p.vy0 * w; }
    const speed = -(vx * nx + vy * ny);
    if (speed < HIT_SPEED) return;
    const at = this.hitIndex.get(key);
    if (at === undefined) {
      this.hitIndex.set(key, this.hits.length);
      this.hits.push({ key, a: A, b: B, speed, nx, ny, x, y });
    } else if (speed > this.hits[at].speed) {
      Object.assign(this.hits[at], { speed, nx, ny, x, y });
    }
  }

  /** Removes closing speed at contacts; applies friction and bounce. */
  velocityPass() {
    for (const c of this.contacts) {
      let vx = 0;
      let vy = 0;
      for (const [p, w] of c.sideA) { vx += (p.x - p.px) * w; vy += (p.y - p.py) * w; }
      for (const [p, w] of c.sideB) { vx -= (p.x - p.px) * w; vy -= (p.y - p.py) * w; }
      const vn = vx * c.nx + vy * c.ny;
      if (vn >= 0) continue;
      const bounce = -vn / SUBSTEP > BOUNCE_MIN ? 0.15 : 0;
      const jn = (-(1 + bounce) * vn) / c.W;
      const tx = vx - vn * c.nx;
      const ty = vy - vn * c.ny;
      const tl = Math.hypot(tx, ty);
      const jt = tl > EPS ? Math.min(0.5 * jn, tl / c.W) / tl : 0;
      const ix = c.nx * jn - tx * jt;
      const iy = c.ny * jn - ty * jt;
      for (const [p, w] of c.sideA) { p.px -= ix * w * p.im; p.py -= iy * w * p.im; }
      for (const [p, w] of c.sideB) { p.px += ix * w * p.im; p.py += iy * w * p.im; }
    }
    const maxStep = MAX_SPEED * SUBSTEP;
    for (const p of this.particles) {
      if (p.im === 0) continue;
      if (p.contact) {
        const dx = p.x - p.px;
        const dy = p.y - p.py;
        const vn = dx * p.nx + dy * p.ny;
        if (vn < 0) {
          // Friction already acted in pushStatic: only the closing speed
          // goes, and a hard landing keeps some of it as a bounce.
          const incoming = -vn;
          const keep = incoming / SUBSTEP > BOUNCE_MIN ? p.bounce * incoming : 0;
          p.px = p.x - (dx - vn * p.nx + p.nx * keep);
          p.py = p.y - (dy - vn * p.ny + p.ny * keep);
        }
      }
      const sx = p.x - p.px;
      const sy = p.y - p.py;
      const sl = Math.hypot(sx, sy);
      if (sl > maxStep) {
        p.px = p.x - (sx / sl) * maxStep;
        p.py = p.y - (sy / sl) * maxStep;
      }
    }
  }

  // ---------- queries and tools ----------

  /** Every shape a ray crosses, nearest first: { kind, shape, tIn, tOut, x, y }. */
  raycast(ox, oy, dx, dy, maxDist) {
    const len = Math.hypot(dx, dy) || 1;
    dx /= len; dy /= len;
    const hits = [];
    const add = (kind, shape, tIn, tOut) => {
      if (tOut < 0 || tIn > maxDist) return;
      const t = Math.max(0, tIn);
      hits.push({ kind, shape, tIn: t, tOut, x: ox + dx * t, y: oy + dy * t });
    };
    for (const C of this.capsules) {
      const span = rayCapsule(ox, oy, dx, dy, C.a.x, C.a.y, C.b.x, C.b.y, C.r);
      if (span) add('capsule', C, span[0], span[1]);
    }
    for (const P of this.polys) {
      let tIn = -Infinity;
      let tOut = Infinity;
      let ok = true;
      for (const e of polyEdges(P)) {
        const dist0 = (ox - e.a.x) * e.nx + (oy - e.a.y) * e.ny - P.skin;
        const dn = dx * e.nx + dy * e.ny;
        if (Math.abs(dn) < EPS) {
          if (dist0 > 0) { ok = false; break; }
          continue;
        }
        const t = -dist0 / dn;
        if (dn < 0) tIn = Math.max(tIn, t); else tOut = Math.min(tOut, t);
        if (tIn > tOut) { ok = false; break; }
      }
      if (ok && tIn <= tOut) add('poly', P, tIn, tOut);
    }
    for (const R of this.rects) {
      const hit = rayBox(ox, oy, dx, dy, R.x, R.y, R.x + R.w, R.y + R.h);
      if (hit) add('rect', R, hit.tIn, hit.tOut);
    }
    hits.sort((m, n) => m.tIn - n.tIn);
    return hits;
  }

  /** The shape under a point: { kind, shape, s } or null. */
  pick(x, y, slop = 0.06) {
    let best = null;
    for (const C of this.capsules) {
      const s = segParam(C.a.x, C.a.y, C.b.x, C.b.y, x, y);
      const d = Math.hypot(x - (C.a.x + (C.b.x - C.a.x) * s), y - (C.a.y + (C.b.y - C.a.y) * s));
      const score = d - C.r;
      if (score <= slop && (!best || score < best.score)) best = { kind: 'capsule', shape: C, s, score };
    }
    for (const P of this.polys) {
      let worst = -Infinity;
      for (const e of polyEdges(P)) worst = Math.max(worst, (x - e.a.x) * e.nx + (y - e.a.y) * e.ny);
      const score = worst - P.skin;
      if (score <= slop && (!best || score < best.score)) best = { kind: 'poly', shape: P, s: 0, score };
    }
    return best;
  }

  /** Holds the point s along a capsule (or a box's nearest corner) at (x, y). */
  grab(shape, s, x, y) {
    let a = shape.a;
    let b = shape.b;
    if (shape.kind === 'poly') {
      a = shape.particles.reduce((m, p) => (Math.hypot(p.x - x, p.y - y) < Math.hypot(m.x - x, m.y - y) ? p : m));
      b = a;
      s = 0;
    }
    this.grabbed = { shape, a, b, s, tx: x, ty: y, fx: x, fy: y, cx: x, cy: y };
    return this.grabbed;
  }

  moveGrab(x, y) {
    const G = this.grabbed;
    if (!G) return;
    G.tx = x; G.ty = y; G.cx = x; G.cy = y;
  }

  release() {
    this.grabbed = null;
  }

  /** Pushes particles away from (x, y); returns who was pushed and how hard. */
  explode(x, y, radius, power) {
    const out = [];
    for (const p of this.particles) {
      if (p.im === 0) continue;
      const dx = p.x - x;
      const dy = p.y - y;
      const d = Math.hypot(dx, dy);
      if (d >= radius) continue;
      const strength = power * (1 - d / radius);
      const nx = d > EPS ? dx / d : 0;
      const ny = d > EPS ? dy / d : -1;
      this.addVelocity(p, nx * strength, ny * strength);
      out.push({ particle: p, strength, nx, ny, dist: d });
    }
    return out;
  }
}

function sideOf(a, b, s) {
  return a === b ? [[a, 1]] : [[a, 1 - s], [b, s]];
}

function rotateAbout(p, cx, cy, ang) {
  if (ang === 0) return;
  const cos = Math.cos(ang);
  const sin = Math.sin(ang);
  const x = p.x - cx;
  const y = p.y - cy;
  p.x = cx + x * cos - y * sin;
  p.y = cy + x * sin + y * cos;
}
