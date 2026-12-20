// VAZEDGAME — Human Anatomy AZE: the camera.
//
// The picture shows a closer part of the room and follows the figure. A view is
// that part in metres, { x, y, w, h }, always the room's shape and never past
// its walls, so the whole room is the widest view there is. While things move
// the picture only gives way as far as it must; once they lie still it frames
// the figure again. The figure itself never leaves the picture. While the player
// carries something, the picture answers to the hand alone: it goes on towards a wall
// as the pointer nears that edge, so a still hand holds still. With reduced
// motion the camera never glides: it stays still, goes with the hand, or cuts. No DOM here: the
// renderer draws a view, and the game turns the pointer into metres with the
// same one.

import { SUBSTEP } from './physics.js';
import { FLOOR } from './scenes.js';

/** How many times closer than the whole room the camera comes. */
export const CLOSE = 1.85;

const MARGIN = 0.35;    // m of room kept round the figure and the things
const RIM = 0.03;       // and the least there ever is round the figure
const ACROSS = 0.4;     // where the figure stands in the picture: it faces right, so a little to the left
const DOWN = 0.38;      // and above the middle, as things fall down (near the floor there is no more room below)
const NEAR_WALL = 0.28; // a side wall this near the edge, in widths of the picture, is taken into it
const RULER = 0.4;      // m from the left wall where the ruler hangs: shown in full, or not at all
const SLACK = 0.3;      // m the figure may shift before the picture follows
const MOVING = 0.35;    // m/s: slower than this is lying still
const SETTLE = 0.6;     // s of stillness before the picture closes in again
const SETTLE_CUT = 1.4; // and before it cuts back, with reduced motion: long enough for the figure to have begun to get up
const LINGER = 1.2;     // s a thing is watched after it stops
const AHEAD = [0.2, 0.4, 0.6]; // s the camera looks ahead of a flying figure
const GLIDE = { fast: 6.5, hand: 8, slow: 2.8 }; // how quickly it follows a throw, goes with the hand, and closes in, 1/s
const EDGE = 0.3;       // the part of the picture, along each side, over which a carrying hand takes it on to the wall
const SHOW = 0.7;       // s a new room is shown whole
// Tools that need the things lying about in the picture, and those that need your platforms.
const FOR_THINGS = new Set(['grab', 'erase']);
const FOR_PLATFORMS = new Set(['grab', 'erase', 'platform', 'top', 'kure', 'qutu']);

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

// ---------- views: pure functions ----------

export const wholeRoom = (room) => ({ x: 0, y: 0, w: room.width, h: room.height });

/** From a point in a picture `width` pixels wide to metres, and back. */
export const toWorld = (view, width, px, py) => ({ x: view.x + (px / width) * view.w, y: view.y + (py / width) * view.w });
export const toScreen = (view, width, x, y) => ({ x: ((x - view.x) / view.w) * width, y: ((y - view.y) / view.w) * width });

/** Whether a view holds a box { x0, y0, x1, y1 }. */
export const holds = (view, box) => box.x0 >= view.x - 1e-9 && box.x1 <= view.x + view.w + 1e-9
  && box.y0 >= view.y - 1e-9 && box.y1 <= view.y + view.h + 1e-9;

/** The view at least w wide with its corner nearest (x, y) that holds a box; what lies past the walls does not count. */
function fit(room, box, x, y, w) {
  const x0 = clamp(box.x0, 0, room.width);
  const x1 = clamp(box.x1, 0, room.width);
  const y0 = clamp(box.y0, 0, room.height);
  const y1 = clamp(box.y1, 0, room.height);
  const shape = room.height / room.width;
  w = clamp(Math.max(w, x1 - x0, (y1 - y0) / shape), room.width / CLOSE, room.width);
  const h = w * shape;
  return {
    x: clamp(clamp(x, x1 - w, x0), 0, room.width - w),
    y: clamp(clamp(y, y1 - h, y0), 0, room.height - h),
    w,
    h,
  };
}

/** The closest view that holds what is needed, with the point looked at in its place. */
export function chooseView(room, need, focus) {
  if (need.x0 < RULER) need = { ...need, x0: 0 };
  const { w, h } = fit(room, need, 0, 0, 0);
  let x = focus.x - w * ACROSS;
  if (x < w * NEAR_WALL) x = 0;
  else if (x + w > room.width - w * NEAR_WALL) x = room.width - w;
  return fit(room, need, x, focus.y - h * DOWN, w);
}

/** The view changed as little as it takes to hold a box: moved, and only then widened. */
export function contain(room, view, box) {
  if (holds(view, box)) return view;
  const { w, h } = fit(room, box, 0, 0, view.w);
  return fit(room, box, view.x + (view.w - w) / 2, view.y + (view.h - h) / 2, w);
}

// ---------- what there is to see ----------

const union = (a, b) => (!a ? b : !b ? a : {
  x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1),
});
const grown = (b, m) => ({ x0: b.x0 - m, y0: b.y0 - m, x1: b.x1 + m, y1: b.y1 + m });
const round = (p, r) => ({ x0: p.x - r, y0: p.y - r, x1: p.x + r, y1: p.y + r });
const speedOf = (p) => Math.hypot(p.x - p.px, p.y - p.py) / SUBSTEP;

/** The box round the whole figure. */
export function figureBox(body) {
  let box = null;
  for (const part of body.parts) box = union(box, union(round(part.pa, part.r), round(part.pb, part.r)));
  return box;
}

/** A thrown thing's box. */
const thingBox = (obj) => obj.particles.reduce((box, p) => union(box, round(p, obj.radius || 0)), null);

/** The first surface straight below a point. */
function surfaceBelow(world, x, y) {
  let top = world.height - FLOOR;
  for (const r of world.rects) if (x >= r.x && x <= r.x + r.w && r.y >= y && r.y < top) top = r.y;
  return top;
}

// ---------- the camera ----------

export function createCamera() {
  let room = { width: 16, height: 10 };
  let view = wholeRoom(room);
  let goal = view;
  let speed = [0, 0, 0]; // of the middle and of the logarithm of the width
  let focus = null;
  let quiet = 0;   // s that nothing has moved for
  let show = 0;    // s left of showing a new room whole
  let dragging = false;
  let carry = null; // of what the pointer carries: the view it was taken up in, and where in it the pointer was
  let wide = false; // the goal is the whole room because it was asked for
  let watched = new WeakMap(); // when each thing last moved
  let inView = new WeakSet();  // what was in the last picture: the figure, and the things that move
  let clock = 0;

  /** A new room: shown whole, for a moment before the camera comes closer or for as long as that is asked for, or close at once. */
  function start(lab, { overview = false, whole = false } = {}) {
    room = { width: lab.world.width, height: lab.world.height };
    focus = null;
    quiet = Infinity;
    dragging = false;
    carry = null;
    speed = [0, 0, 0];
    watched = new WeakMap();
    inView = new WeakSet([lab.body.obj]);
    show = overview ? SHOW : 0;
    wide = overview || whole;
    goal = wide ? wholeRoom(room) : framed(lab, figureBox(lab.body), 'grab');
    view = goal;
  }

  /** The middle of the figure, by weight, and how fast it travels. */
  function middle(body) {
    let m = 0;
    let x = 0;
    let y = 0;
    let vx = 0;
    let vy = 0;
    let fastest = 0;
    for (const p of body.obj.particles) {
      m += p.mass;
      x += p.x * p.mass;
      y += p.y * p.mass;
      vx += ((p.x - p.px) / SUBSTEP) * p.mass;
      vy += ((p.y - p.py) / SUBSTEP) * p.mass;
    }
    for (const name of ['head', 'chest', 'pelvis']) fastest = Math.max(fastest, speedOf(body.points[name]));
    return { x: x / m, y: y / m, vx: vx / m, vy: vy / m, fastest };
  }

  /** What a tool works on, besides the figure. */
  function lying(lab, tool) {
    let box = null;
    if (FOR_THINGS.has(tool)) for (const obj of lab.world.objects) if (obj !== lab.body.obj) box = union(box, thingBox(obj));
    if (FOR_PLATFORMS.has(tool)) {
      for (const r of lab.world.rects) if (r.data.user) box = union(box, { x0: r.x, y0: r.y, x1: r.x + r.w, y1: r.y + r.h });
    }
    return box && grown(box, MARGIN / 2);
  }

  /** The picture of a figure at rest. It does not stir for a small shift. */
  function framed(lab, figure, tool) {
    const c = middle(lab.body);
    if (!focus || Math.hypot(c.x - focus.x, c.y - focus.y) > SLACK) focus = c;
    return chooseView(room, union(grown(figure, MARGIN), lying(lab, tool)), focus);
  }

  /** Where something that flies will be in the next moments, with r of room round it. */
  function ahead(world, { x, y, vx, vy }, r) {
    if (Math.hypot(vx, vy) <= 1) return null;
    const floor = surfaceBelow(world, x, y);
    return AHEAD.reduce((box, t) => union(box, round({ x: x + vx * t, y: Math.min(floor, y + vy * t + (world.gravity * t * t) / 2) }, r)), null);
  }

  const watching = (obj) => clock - (watched.get(obj) ?? -Infinity) < LINGER;

  /** The room needed while things move: the figure, where it is going and what is under it, and whatever else flies. */
  function needed(lab, figure, tool) {
    const { world, body } = lab;
    const c = middle(body);
    let need = union(figure, round({ x: c.x, y: surfaceBelow(world, c.x, c.y) }, 0));
    const flight = ahead(world, c, 0.5);
    if (flight) need = union(need, flight);
    for (const obj of world.objects) {
      if (obj === body.obj || !watching(obj)) continue;
      need = union(need, thingBox(obj));
      const p = obj.particles[0];
      const path = ahead(world, { x: p.x, y: p.y, vx: (p.x - p.px) / SUBSTEP, vy: (p.y - p.py) / SUBSTEP }, 0.2);
      if (path) need = union(need, path);
    }
    return union(grown(need, MARGIN), lying(lab, tool));
  }

  /** How far a hand at f, 0 to 1 across the picture, has come from where it took hold, or from EDGE, to the far side. */
  function towards(f, f0) {
    const from = Math.max(1 - EDGE, f0);
    return clamp((f - from) / (Math.max(1, from + 0.04) - from), 0, 1);
  }

  /**
   * The view while something is carried. It depends only on where the hand is, so a hand
   * that stands still holds still, up is straight up, and every place in the room can be
   * reached. The hand leads: what it does not hold may be out of the picture meanwhile.
   */
  function carried(hold) {
    const { view: from, fx, fy } = carry;
    const { x: px, y: py } = hold ? across(hold) : { x: fx, y: fy };
    const right = room.width - from.x - from.w;
    const down = room.height - from.y - from.h;
    return {
      ...from,
      x: from.x + right * towards(px, fx) - from.x * towards(1 - px, 1 - fx),
      y: from.y + down * towards(py, fy) - from.y * towards(1 - py, 1 - fy),
    };
  }

  /** Where a pointer is in the picture, 0 to 1 each way. */
  const across = ({ width, px, py }) => ({ x: px / width, y: (py / width) * (room.width / room.height) });

  /** The camera eases towards the goal: a critically damped spring, the same at any frame rate. */
  function glide(dt, rate) {
    const at = [view.x + view.w / 2, view.y + view.h / 2, Math.log(view.w)];
    const to = [goal.x + goal.w / 2, goal.y + goal.h / 2, Math.log(goal.w)];
    const fade = Math.exp(-rate * dt);
    const next = at.map((a, i) => {
      const d = a - to[i];
      const k = speed[i] + rate * d;
      speed[i] = (speed[i] - rate * k * dt) * fade;
      return to[i] + (d + k * dt) * fade;
    });
    const w = clamp(Math.exp(next[2]), room.width / CLOSE, room.width);
    const h = (w * room.height) / room.width;
    const there = Math.abs(w - goal.w) + Math.abs(next[0] - to[0]) + Math.abs(next[1] - to[1]) < 5e-4
      && Math.hypot(...speed) < 5e-3;
    if (there) speed = [0, 0, 0];
    return there ? goal : { x: clamp(next[0] - w / 2, 0, room.width - w), y: clamp(next[1] - h / 2, 0, room.height - h), w, h };
  }

  /**
   * One frame. `dt` is the time that passed, `played` how much of it the lab
   * did (none while paused). `tool` is the tool in hand; `drag` says that the
   * pointer is down with it; `hold` is where a pointer that holds something is,
   * { width, px, py }; `whole` asks for the whole room, once the pointer is up;
   * `still` for no motion.
   */
  function update(dt, lab, { played = dt, tool = 'grab', drag = false, hold = null, whole = false, still = false, pixels = 0 } = {}) {
    const { world, body } = lab;
    const before = view;
    const figure = figureBox(body);
    const shape = world.grabbed?.shape;
    const thing = shape && world.objects.find((o) => o.capsules.includes(shape) || o.polys.includes(shape));
    const held = thing ? (thing === body.obj ? figure : thingBox(thing)) : null;
    let keep = grown(union(figure, held), RIM);

    clock += played;
    const settle = still ? SETTLE_CUT : SETTLE;
    let moving = middle(body).fastest > MOVING || body.state === 'rising' || Boolean(drag);
    for (const obj of world.objects) {
      if (obj === body.obj) continue;
      if (obj.particles.some((p) => speedOf(p) > MOVING)) { watched.set(obj, clock); moving = true; }
      // What was seen to fly is not lost sight of, unless the hand is busy: then the picture is the hand's.
      if (!drag && watching(obj) && inView.has(obj)) keep = union(keep, grown(thingBox(obj), RIM));
    }
    quiet = moving ? 0 : quiet + played;
    if (drag && !dragging) { // the picture stops under the pointer
      goal = view;
      speed = [0, 0, 0];
      show = 0;
    }
    dragging = Boolean(drag);
    if (!drag || !held) carry = null;
    else if (!carry) {
      const { x, y } = hold ? across(hold) : { x: 0.5, y: 0.5 };
      carry = { view, fx: x, fy: y };
    }
    if (show > 0) show -= dt;

    let left = false; // the whole room has just been left
    if (carry) goal = carried(hold);
    else if (drag) goal = contain(room, goal, keep); // aiming: it stays put, whatever else was asked for
    else if (whole || show > 0) { goal = wholeRoom(room); wide = true; }
    else {
      left = wide;
      wide = false;
      if (quiet >= settle && tool !== 'erase') goal = framed(lab, figure, tool);
      else if (left) goal = chooseView(room, needed(lab, figure, tool), middle(body)); // even in a pause, when nothing comes to rest
      else goal = contain(room, goal, needed(lab, figure, tool)); // and for the eraser: the next thing to go stays where it was seen
    }
    if (pixels) { // at rest the picture lies on whole pixels, and is sharp
      const grain = goal.w / pixels;
      goal = {
        ...goal,
        x: Math.min(Math.round(goal.x / grain) * grain, room.width - goal.w),
        y: Math.min(Math.round(goal.y / grain) * grain, room.height - goal.h),
      };
    }

    if (still) {
      // While things move, one cut to the whole room; when they have settled, one back.
      if (carry || whole || left || quiet >= settle) view = goal;
      else if (!holds(view, keep) || goal.w > view.w * 1.25) view = goal = wholeRoom(room);
    } else if (dt > 0) {
      view = glide(dt, carry ? GLIDE.hand : quiet < SETTLE && !holds(view, inner(goal)) ? GLIDE.fast : GLIDE.slow);
      // A figure let go of half out of the picture is glided to; from then on it stays in it.
      const tight = carry || !inView.has(body.obj) ? view : contain(room, view, keep);
      if (tight !== view) {
        // The figure outran it: the camera goes along at its speed.
        speed[0] = clamp((tight.x + tight.w / 2 - before.x - before.w / 2) / dt, -12, 12);
        speed[1] = clamp((tight.y + tight.h / 2 - before.y - before.h / 2) / dt, -12, 12);
        view = tight;
      }
    }
    for (const obj of world.objects) {
      if (obj === body.obj ? holds(view, inRoom(figure)) : watching(obj) && holds(view, thingBox(obj))) inView.add(obj);
      else inView.delete(obj);
    }
    return view;
  }

  /** The part of a box that is inside the walls. */
  const inRoom = (b) => ({ x0: Math.max(0, b.x0), y0: Math.max(0, b.y0), x1: Math.min(room.width, b.x1), y1: Math.min(room.height, b.y1) });

  /** A view a hair smaller, so that rounding does not count as leaving the picture. */
  const inner = (v) => ({ x0: v.x + 0.01, y0: v.y + 0.01, x1: v.x + v.w - 0.01, y1: v.y + v.h - 0.01 });

  return {
    start,
    update,
    get view() { return view; },
  };
}
