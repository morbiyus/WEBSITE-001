import { test } from 'node:test';
import assert from 'node:assert/strict';

import { World, SUBSTEP } from '../js/games/anatomy/physics.js';

const run = (world, seconds) => {
  for (let i = 0; i < Math.round(seconds / SUBSTEP); i++) world.tick();
};
const near = (actual, expected, tol, msg) =>
  assert.ok(Math.abs(actual - expected) <= tol, `${msg}: expected ${expected} ± ${tol}, got ${actual}`);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

test('physics: a dropped particle comes to rest on the floor, not in it', () => {
  const w = new World({ width: 10, height: 10 });
  const p = w.addParticle(5, 5, { mass: 1, radius: 0.2 });
  run(w, 3);
  near(p.y, 9.8, 0.005, 'resting height');
  near(w.velocity(p).y, 0, 0.05, 'resting speed');
});

test('physics: gravity accelerates a falling particle at about 9.8 m/s²', () => {
  const w = new World({ width: 10, height: 100 });
  const p = w.addParticle(5, 1, { mass: 1, radius: 0.1 });
  run(w, 1);
  near(w.velocity(p).y, 9.8, 0.2, 'speed after 1 s');
  near(p.y, 1 + 4.9, 0.15, 'distance after 1 s');
});

test('physics: a stick keeps a pendulum at its rest length', () => {
  const w = new World({ width: 10, height: 10 });
  const pin = w.addParticle(5, 2, { mass: Infinity });
  const bob = w.addParticle(6, 2, { mass: 1, radius: 0.05 });
  w.addStick(pin, bob);
  let worst = 0;
  for (let i = 0; i < 240; i++) {
    w.tick();
    worst = Math.max(worst, Math.abs(dist(pin, bob) - 1));
  }
  assert.ok(worst < 0.01, `length drift ${worst}`);
  assert.ok(bob.y > 2.5, 'the bob swings down');
  assert.equal(pin.x, 5, 'pinned particle never moves');
});

test('physics: a joint limit holds a hanging limb at its nearest allowed angle, on the right side', () => {
  const w = new World({ width: 10, height: 10 });
  const a = w.addParticle(5, 5, { mass: Infinity });
  const b = w.addParticle(5, 6, { mass: Infinity });
  const c = w.addParticle(5, 6.5, { mass: 1, radius: 0.05 }); // hangs straight down: angle 0
  w.addStick(b, c);
  const joint = w.addJoint({ a, b, c, min: 0.5, max: 1.0 });
  run(w, 2);
  near(w.angleOf(joint), 0.5, 0.03, 'settles on the lower limit');
  // Positive angles turn the limb clockwise on screen (y points down): a
  // limb hanging below b swings towards smaller x.
  assert.ok(c.x < 5, `c should be left of b, got x=${c.x}`);
});

test('physics: a joint limit takes the short way back across ±180°', () => {
  const w = new World({ width: 10, height: 10, gravity: 0 });
  const a = w.addParticle(5, 5, { mass: Infinity });
  const b = w.addParticle(5, 6, { mass: Infinity });
  // c points almost straight back up at b: angle ≈ +3.0 rad, just past the
  // -2.9 limit when measured the short way round.
  const c = w.addParticle(5 - Math.sin(3.0) * 0.5, 6 + Math.cos(3.0) * 0.5, { mass: 1, radius: 0.05 });
  w.addStick(b, c);
  const joint = w.addJoint({ a, b, c, min: -2.9, max: 0.9 });
  w.tick();
  near(w.angleOf(joint), -2.9, 0.02, 'snaps to the near limit, not across to +0.9');
});

test('physics: a pose spring turns a joint towards its target angle', () => {
  const w = new World({ width: 10, height: 10, gravity: 0 });
  const a = w.addParticle(5, 5, { mass: Infinity });
  const b = w.addParticle(5, 6, { mass: Infinity });
  const c = w.addParticle(5, 6.5, { mass: 1, radius: 0.05 });
  w.addStick(b, c);
  const joint = w.addJoint({ a, b, c, min: -3, max: 3 });
  joint.target = -1;
  joint.k = 0.1;
  run(w, 2);
  near(w.angleOf(joint), -1, 0.05, 'reaches the target');
  joint.k = 0;
  const before = w.angleOf(joint);
  run(w, 0.5);
  near(w.angleOf(joint), before, 0.01, 'a slack spring applies no turn');
});

// A free three-part limb of unequal masses, bending at its joint in empty
// space. Its muscles are internal forces: they may change its shape, but not
// move its centre of mass or set it spinning. (Sticks are left out of the
// spin test: they correct along the current direction, which is off by a
// second-order amount during fast turns, and that is not what is tested.)
function freeLimb({ sticks = true } = {}) {
  const w = new World({ width: 20, height: 20, gravity: 0 });
  const a = w.addParticle(9, 10, { mass: 5 });
  const b = w.addParticle(10, 10, { mass: 2 });
  const c = w.addParticle(10.4, 10.3, { mass: 1 });
  if (sticks) {
    w.addStick(a, b);
    w.addStick(b, c);
  }
  const joint = w.addJoint({ a, b, c, min: -2, max: 2 });
  joint.target = 1.2;
  joint.k = 0.08;
  const pts = [a, b, c];
  const com = () => {
    const m = pts.reduce((s, p) => s + p.mass, 0);
    return {
      x: pts.reduce((s, p) => s + p.mass * p.x, 0) / m,
      y: pts.reduce((s, p) => s + p.mass * p.y, 0) / m,
    };
  };
  const spin = () => {
    const o = com();
    return pts.reduce((s, p) => {
      const v = w.velocity(p);
      return s + p.mass * ((p.x - o.x) * v.y - (p.y - o.y) * v.x);
    }, 0);
  };
  return { w, joint, com, spin };
}

test('physics: a joint bending in free space keeps the limb’s centre of mass still', () => {
  const { w, joint, com } = freeLimb();
  const start = com();
  run(w, 1.5);
  near(w.angleOf(joint), 1.2, 0.05, 'the joint reaches its target');
  near(com().x, start.x, 1e-3, 'centre of mass x');
  near(com().y, start.y, 1e-3, 'centre of mass y');
});

test('physics: a joint bending in free space does not set the limb spinning', () => {
  const { w, joint, spin } = freeLimb({ sticks: false });
  run(w, 1.5);
  near(w.angleOf(joint), 1.2, 0.05, 'the joint reaches its target');
  near(spin(), 0, 1e-3, 'angular momentum, kg·m²/s');
});

test('physics: a particle lands on a static platform', () => {
  const w = new World({ width: 10, height: 10 });
  w.addRect(4, 6, 2, 0.5);
  const p = w.addParticle(5, 2, { mass: 1, radius: 0.1 });
  run(w, 2);
  near(p.y, 5.9, 0.005, 'rests on top of the platform');
});

test('physics: a fast particle does not tunnel through a thin platform', () => {
  const w = new World({ width: 10, height: 20, gravity: 0 });
  w.addRect(2, 10, 6, 0.1);
  const p = w.addParticle(5, 8, { mass: 1, radius: 0.05 });
  w.setVelocity(p, 0, 60); // 0.5 m per substep, five times the platform's thickness
  run(w, 0.5);
  assert.ok(p.y <= 10 - 0.05 + 1e-6, `ended at y=${p.y}`);
});

test('physics: a landing records how hard the particle hit', () => {
  const w = new World({ width: 10, height: 10, gravity: 0 });
  const p = w.addParticle(5, 9, { mass: 1, radius: 0.1 });
  w.setVelocity(p, 0, 12);
  run(w, 0.2);
  near(p.impact, 12, 0.5, 'impact speed');
  w.clearImpacts();
  assert.equal(p.impact, 0);
});

test('physics: two overlapping balls separate to touching distance without flying apart', () => {
  const w = new World({ width: 10, height: 10, gravity: 0 });
  const A = w.addBall(5, 5, 0.3, 1);
  const B = w.addBall(5.2, 5, 0.3, 1);
  run(w, 0.5);
  near(dist(A.particles[0], B.particles[0]), 0.6, 0.01, 'centre distance');
});

test('physics: a box settles on the floor and stays square', () => {
  const w = new World({ width: 10, height: 10 });
  const box = w.addBox(5, 7, 1, 1, 10);
  run(w, 3);
  const ys = box.particles.map((p) => p.y);
  near(Math.max(...ys), 10 - box.radius, 0.01, 'bottom corners on the floor');
  near(Math.min(...ys), 9 - box.radius, 0.02, 'top corners one metre up');
  near(dist(box.particles[0], box.particles[2]), Math.SQRT2, 0.01, 'diagonal keeps its length');
});

// A low, wide box (0.6 m by 0.3 m, 10 kg, friction 0.7) resting on the floor.
function restingBox() {
  const w = new World({ width: 10, height: 10 });
  const box = w.addBox(5, 9.83, 0.6, 0.3, 10);
  run(w, 1);
  return { w, box, top: box.particles.slice(0, 2), bottom: box.particles.slice(2) };
}

test('physics: friction holds a resting box against a gentle steady push on its top', () => {
  const { w, box, top } = restingBox();
  // 0.15 g on the top corners only: the sticks carry it to the bottom ones,
  // well inside what friction 0.7 can hold.
  w.controllers.push((h) => { for (const p of top) w.addVelocity(p, 0.15 * 9.81 * h, 0); });
  const x0 = box.particles.map((p) => p.x);
  run(w, 3);
  const moved = Math.max(...box.particles.map((p, i) => Math.abs(p.x - x0[i])));
  assert.ok(moved < 0.002, `the box crept ${moved} m`);
});

test('physics: a box sliding on the floor stops where Coulomb friction says', () => {
  const { w, box } = restingBox();
  const x0 = box.particles[0].x;
  for (const p of box.particles) w.addVelocity(p, 3, 0);
  run(w, 2);
  // v² / (2 μ g) = 9 / (2 · 0.7 · 9.81) ≈ 0.66 m
  near(box.particles[0].x - x0, 0.66, 0.15, 'sliding distance');
  near(w.velocity(box.particles[0]).x, 0, 0.01, 'at rest again');
});

test('physics: a ball dropped on a box ends up on top of it', () => {
  const w = new World({ width: 10, height: 10 });
  const box = w.addBox(5, 9.4, 1.2, 1.2, 30);
  const ball = w.addBall(5, 6, 0.2, 1);
  run(w, 2);
  // Box corners rest one skin above the floor; the box surface is one more
  // skin out from its corners.
  near(ball.particles[0].y, 10 - 2 * box.radius - 1.2 - 0.2, 0.02, 'ball rests on the box top');
});

test('physics: a capsule lying on the floor is held up by both ends', () => {
  const w = new World({ width: 10, height: 10 });
  const a = w.addParticle(4, 8, { mass: 2, radius: 0.15 });
  const b = w.addParticle(6, 8, { mass: 2, radius: 0.15 });
  w.addStick(a, b);
  w.addCapsule(a, b, 0.15, { name: 'test' });
  run(w, 3);
  near(a.y, 9.85, 0.01, 'end a');
  near(b.y, 9.85, 0.01, 'end b');
});

test('physics: a ball falling on a capsule comes to rest on it', () => {
  const w = new World({ width: 10, height: 10 });
  const a = w.addParticle(3, 9.8, { mass: 20, radius: 0.2 });
  const b = w.addParticle(7, 9.8, { mass: 20, radius: 0.2 });
  w.addStick(a, b);
  w.addCapsule(a, b, 0.2, {});
  const ball = w.addBall(5, 6, 0.25, 2);
  run(w, 2);
  near(ball.particles[0].y, 9.8 - 0.2 - 0.25, 0.02, 'ball rests on the capsule');
});

test('physics: a fast collision between shapes is reported with its speed', () => {
  const w = new World({ width: 20, height: 20, gravity: 0 });
  const a = w.addParticle(8, 10, { mass: 5, radius: 0.1 });
  const b = w.addParticle(12, 10, { mass: 5, radius: 0.1 });
  w.addStick(a, b);
  const cap = w.addCapsule(a, b, 0.1, { name: 'target' });
  const ball = w.addBall(10, 5, 0.2, 3);
  w.setVelocity(ball.particles[0], 0, 15);
  run(w, 0.5);
  const hit = w.hits.find((h) => h.a === cap || h.b === cap);
  assert.ok(hit, 'collision recorded');
  near(hit.speed, 15, 0.5, 'closing speed');
  w.clearImpacts();
  assert.equal(w.hits.length, 0);
});

test('physics: raycast finds entry and exit through a capsule', () => {
  const w = new World({ width: 20, height: 20, gravity: 0 });
  const a = w.addParticle(4, 5, { mass: 1 });
  const b = w.addParticle(6, 5, { mass: 1 });
  const cap = w.addCapsule(a, b, 0.5, { name: 'limb' });

  let hits = w.raycast(0, 5, 1, 0, 50);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].shape, cap);
  near(hits[0].tIn, 3.5, 1e-9, 'enters the rounded end');
  near(hits[0].tOut, 6.5, 1e-9, 'leaves the other rounded end');

  hits = w.raycast(5, 0, 0, 1, 50);
  near(hits[0].tIn, 4.5, 1e-9, 'enters the side');
  near(hits[0].tOut, 5.5, 1e-9, 'leaves the side');

  assert.equal(w.raycast(0, 6, 1, 0, 50).length, 0, 'passes 0.5 m beside it');
  assert.equal(w.raycast(0, 5, 1, 0, 3).length, 0, 'stops short of it');
});

test('physics: raycast sorts hits by distance and reports rects and boxes', () => {
  const w = new World({ width: 20, height: 20, gravity: 0 });
  const rect = w.addRect(8, 4, 1, 2);
  const ball = w.addBall(4, 5, 0.5, 1);
  const box = w.addBox(6.5, 5, 1, 1, 1);
  const hits = w.raycast(0, 5, 1, 0, 50);
  assert.deepEqual(hits.map((h) => h.kind), ['capsule', 'poly', 'rect']);
  assert.equal(hits[0].shape, ball.capsule);
  assert.equal(hits[1].shape, box.poly);
  near(hits[1].tIn, 6 - box.radius, 1e-9, 'box entry, skin included');
  assert.equal(hits[2].shape, rect);
  near(hits[2].tIn, 8, 1e-9, 'rect entry');
  near(hits[2].tOut, 9, 1e-9, 'rect exit');
});

test('physics: an explosion pushes nearby particles away, closer ones harder', () => {
  const w = new World({ width: 20, height: 20, gravity: 0 });
  const close = w.addParticle(11, 10, { mass: 1 });
  const far = w.addParticle(8, 10, { mass: 1 });
  const out = w.addParticle(10, 14, { mass: 1 });
  const hit = w.explode(10, 10, 3, 20);
  assert.ok(w.velocity(close).x > 0, 'pushed to the right');
  assert.ok(w.velocity(far).x < 0, 'pushed to the left');
  assert.ok(Math.abs(w.velocity(close).x) > Math.abs(w.velocity(far).x), 'closer means harder');
  assert.deepEqual(w.velocity(out), { x: 0, y: 0 }, 'outside the radius nothing happens');
  assert.equal(hit.length, 2);
  assert.ok(hit.some((e) => e.particle === close) && hit.some((e) => e.particle === far));
});

test('physics: grabbing drags a capsule point to the pointer and a release keeps the throw', () => {
  const w = new World({ width: 20, height: 20, gravity: 0 });
  const a = w.addParticle(5, 5, { mass: 1, radius: 0.1 });
  const b = w.addParticle(6, 5, { mass: 1, radius: 0.1 });
  w.addStick(a, b);
  const cap = w.addCapsule(a, b, 0.1, {});
  w.grab(cap, 0.5, 5.5, 5);
  for (let i = 0; i < 60; i++) {
    w.moveGrab(5.5 + i * 0.05, 5);
    w.tick();
  }
  near((a.x + b.x) / 2, 5.5 + 59 * 0.05, 0.1, 'the grabbed point follows the pointer');
  w.release();
  assert.ok(w.velocity(a).x > 3, `released with speed ${w.velocity(a).x}`);
});

test('physics: pick finds the shape under a point', () => {
  const w = new World({ width: 20, height: 20, gravity: 0 });
  const a = w.addParticle(5, 5, { mass: 1 });
  const b = w.addParticle(7, 5, { mass: 1 });
  const cap = w.addCapsule(a, b, 0.3, {});
  const ball = w.addBall(10, 5, 0.4, 1);
  const box = w.addBox(14, 5, 1, 1, 1);
  const p1 = w.pick(6.5, 5.1);
  assert.equal(p1.shape, cap);
  near(p1.s, 0.75, 1e-9, 'position along the capsule');
  assert.equal(w.pick(10.2, 5).shape, ball.capsule);
  assert.equal(w.pick(14.1, 5.1).shape, box.poly);
  assert.equal(w.pick(8.5, 5), null);
});

test('physics: removing an object takes its particles and shapes out of the world', () => {
  const w = new World({ width: 10, height: 10 });
  const box = w.addBox(5, 5, 1, 1, 1);
  const ball = w.addBall(2, 2, 0.2, 1);
  w.removeObject(box);
  assert.equal(w.particles.length, 1);
  assert.equal(w.polys.length, 0);
  assert.equal(w.sticks.length, 0);
  assert.deepEqual(w.objects, [ball]);
  run(w, 0.5); // still steps cleanly
  const rect = w.addRect(0, 8, 10, 1);
  w.removeRect(rect);
  assert.equal(w.rects.length, 0);
});
