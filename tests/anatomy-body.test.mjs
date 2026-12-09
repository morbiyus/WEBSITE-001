import { test } from 'node:test';
import assert from 'node:assert/strict';

import { World, SUBSTEP } from '../js/games/anatomy/physics.js';
import { createBody } from '../js/games/anatomy/body.js';

const GROUND = 8;
const run = (world, seconds, each) => {
  for (let i = 0; i < Math.round(seconds / SUBSTEP); i++) {
    world.tick();
    if (each) each();
  }
};
const height = (p) => GROUND - p.y;
const near = (actual, expected, tol, msg) =>
  assert.ok(Math.abs(actual - expected) <= tol, `${msg}: expected ${expected} ± ${tol}, got ${actual}`);

function setup() {
  const world = new World({ width: 12, height: GROUND });
  const body = createBody(world, { x: 6, ground: GROUND });
  return { world, body, P: body.points };
}

test('body: a healthy body stands on its own', () => {
  const { world, body, P } = setup();
  run(world, 3);
  assert.equal(body.state, 'standing');
  const h = height(P.pelvis);
  assert.ok(h > 0.8 && h < 0.95, `pelvis height ${h}`);
  assert.ok(height(P.head) > 1.45, `head height ${height(P.head)}`);
  assert.ok(Math.abs(P.neck.x - P.pelvis.x) < 0.15, 'upright torso');
});

test('body: an unconscious body goes limp and falls', () => {
  const { world, body, P } = setup();
  run(world, 0.5);
  body.health.conscious = false;
  body.health.tone = 0;
  run(world, 2.5);
  assert.equal(body.state, 'down');
  assert.ok(height(P.pelvis) < 0.45, `pelvis height ${height(P.pelvis)}`);
  assert.ok(height(P.head) < 0.5, `head height ${height(P.head)}`);
});

test('body: joint limits hold through a fall (no backwards knees or elbows)', () => {
  const { world, body } = setup();
  body.health.conscious = false;
  body.health.tone = 0;
  const knees = body.joints.filter((j) => j.name.startsWith('knee'));
  const elbows = body.joints.filter((j) => j.name.startsWith('elbow'));
  assert.equal(knees.length, 2);
  assert.equal(elbows.length, 2);
  let worstKnee = Infinity;
  let worstElbow = -Infinity;
  run(world, 3, () => {
    for (const j of knees) worstKnee = Math.min(worstKnee, world.angleOf(j));
    for (const j of elbows) worstElbow = Math.max(worstElbow, world.angleOf(j));
  });
  assert.ok(worstKnee > -0.08, `knee bent backwards to ${worstKnee}`);
  assert.ok(worstElbow < 0.08, `elbow bent backwards to ${worstElbow}`);
});

test('body: a broken leg brings the body down and keeps it down', () => {
  const { world, body, P } = setup();
  run(world, 0.5);
  body.health.regions.legL = 0;
  run(world, 3);
  assert.equal(body.state, 'down');
  run(world, 4);
  assert.equal(body.state, 'down');
  assert.ok(height(P.pelvis) < 0.45, `pelvis height ${height(P.pelvis)}`);
});

test('body: a short drop lands on its feet and keeps standing', () => {
  const world = new World({ width: 12, height: GROUND });
  const body = createBody(world, { x: 6, ground: GROUND - 0.8 });
  const seen = new Set();
  run(world, 3, () => seen.add(body.state));
  assert.deepEqual([...seen], ['standing']);
  const h = height(body.points.pelvis);
  assert.ok(h > 0.8 && h < 0.95, `pelvis height ${h}`);
});

test('body: nothing holds or pushes a body in mid-air: it falls at g', () => {
  const world = new World({ width: 12, height: GROUND });
  const body = createBody(world, { x: 6, ground: GROUND - 2 });
  const y0 = body.points.pelvis.y;
  run(world, 0.3);
  near(body.points.pelvis.y - y0, 0.5 * 9.81 * 0.3 * 0.3, 0.02, 'pelvis drop after 0.3 s');
});

test('body: a long fall is a fall', () => {
  const world = new World({ width: 12, height: GROUND });
  const body = createBody(world, { x: 6, ground: GROUND - 3 });
  const seen = new Set();
  run(world, 1, () => seen.add(body.state));
  assert.ok(seen.has('down'), [...seen].join());
});

const shove = (world, P, speed) => {
  for (const p of [P.head, P.neck, P.chest]) world.addVelocity(p, speed, 0);
};

test('body: a light push to the upper body is caught without a fall', () => {
  const { world, body, P } = setup();
  run(world, 0.5);
  shove(world, P, 2);
  const seen = new Set();
  run(world, 3, () => seen.add(body.state));
  assert.deepEqual([...seen], ['standing']);
});

test('body: a firm shove to the upper body knocks it over, either way', () => {
  for (const speed of [4, -4]) {
    const { world, body, P } = setup();
    run(world, 0.5);
    shove(world, P, speed);
    const seen = new Set();
    run(world, 1, () => seen.add(body.state));
    assert.ok(seen.has('down'), `a ${speed} m/s shove should knock it down`);
  }
});

test('body: a conscious body that is knocked over gets back up', () => {
  const { world, body, P } = setup();
  run(world, 0.5);
  for (const p of [P.head, P.neck, P.chest]) world.addVelocity(p, 7, 0);
  const seen = new Set();
  run(world, 9, () => seen.add(body.state));
  assert.ok(seen.has('down'), 'it fell');
  assert.ok(seen.has('rising'), 'it tried to get up');
  assert.equal(body.state, 'standing');
  assert.ok(height(P.pelvis) > 0.8, `pelvis height ${height(P.pelvis)}`);
});

test('body: a body held by the pointer does not try to balance', () => {
  const { world, body, P } = setup();
  run(world, 0.5);
  world.grab(body.part('forearmL').capsule, 1, P.handL.x, P.handL.y);
  run(world, 0.1);
  assert.equal(body.state, 'held');
  world.moveGrab(P.handL.x, 3);
  run(world, 1);
  assert.equal(body.state, 'held');
  world.release();
  run(world, 0.1);
  assert.notEqual(body.state, 'held');
});

test('body: the frame of a part puts its front on the side the body faces', () => {
  const { body } = setup();
  const chest = body.part('chest');
  const heart = body.organAt(chest, 'heart');
  const spine = body.boneAt(chest);
  assert.ok(heart.x > spine.x, `heart (${heart.x}) in front of the spine (${spine.x})`);
  const belly = body.part('abdomen');
  assert.ok(body.organAt(belly, 'liver').x > body.organAt(belly, 'kidneys').x, 'kidneys sit at the back');
  const brain = body.organAt(body.part('head'), 'brain');
  assert.ok(brain.y < body.points.neck.y, 'brain above the neck');
});

test('body: every capsule of the body maps back to its part', () => {
  const { world, body } = setup();
  const bodyCaps = world.capsules.filter((c) => c.data.part);
  assert.equal(bodyCaps.length, body.parts.length);
  for (const part of body.parts) assert.equal(part.capsule.data.part, part);
});
