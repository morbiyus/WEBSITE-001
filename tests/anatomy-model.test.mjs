import { test } from 'node:test';
import assert from 'node:assert/strict';

import { World } from '../js/games/anatomy/physics.js';
import { createBody } from '../js/games/anatomy/body.js';
import { createAnatomy } from '../js/games/anatomy/anatomy.js';

const GROUND = 8;
const FRAME = 1 / 60;

function setup({ ground = GROUND, random = () => 0.5 } = {}) {
  const world = new World({ width: 12, height: GROUND });
  const body = createBody(world, { x: 6, ground });
  const anatomy = createAnatomy(body, { world, random });
  return { world, body, anatomy, P: body.points };
}

// The game loop: physics, then the anatomy model, once a frame.
function sim(world, anatomy, seconds, each) {
  for (let i = 0; i < Math.round(seconds / FRAME); i++) {
    world.step(FRAME);
    anatomy.update(FRAME);
    if (each) each();
  }
}

const texts = (anatomy) => anatomy.log.map((e) => e.text).join(' | ');
const logged = (anatomy, text) => anatomy.log.some((e) => e.text.includes(text));
const organ = (anatomy, id) => anatomy.organs().find((o) => o.id === id).health;
const near = (actual, expected, tol, what) => assert.ok(Math.abs(actual - expected) <= tol, `${what}: ${actual} vs ${expected} ± ${tol}`);
// Shots come from the front: the figure faces +x, so from the right.
const FRONT = 11.5;

test('anatomy: a healthy subject has normal vital signs and no injuries', () => {
  const { world, anatomy } = setup();
  sim(world, anatomy, 2);
  const v = anatomy.vitals();
  assert.equal(v.conscious, true);
  assert.equal(v.dead, false);
  assert.ok(v.pulse >= 60 && v.pulse <= 100, `pulse ${v.pulse}`);
  assert.ok(v.breathing >= 12 && v.breathing <= 20, `breathing ${v.breathing}`);
  assert.ok(v.oxygen >= 95, `oxygen ${v.oxygen}`);
  assert.equal(v.status.text, 'Sağlam');
  assert.deepEqual(anatomy.fractures(), []);
  assert.ok(anatomy.organs().every((o) => o.health === 1));
  assert.equal(anatomy.log.length, 0, texts(anatomy));
});

test('anatomy: a 1.5 m drop breaks nothing', () => {
  const { world, anatomy } = setup({ ground: GROUND - 1.5 });
  sim(world, anatomy, 3);
  assert.deepEqual(anatomy.fractures(), []);
  assert.equal(anatomy.vitals().conscious, true);
});

test('anatomy: landing on the feet from 6 m breaks the shins and feet, and the subject cannot stand', () => {
  const { world, body, anatomy } = setup({ ground: GROUND - 6 });
  sim(world, anatomy, 3);
  const broken = anatomy.fractures();
  for (const name of ['Sol baldır sümükləri', 'Sağ baldır sümükləri', 'Sol pəncə sümükləri', 'Sağ pəncə sümükləri']) {
    assert.ok(broken.includes(name), `${name} in [${broken}]`);
  }
  assert.ok(logged(anatomy, 'Sol baldır sümükləri sındı'), texts(anatomy));
  assert.equal(body.canStand(), false);
  assert.notEqual(body.state, 'standing');
});

test('anatomy: a hard blow to the head knocks the subject out; they come round later', () => {
  const { world, body, anatomy } = setup();
  sim(world, anatomy, 0.5);
  anatomy.hit('head', 9);
  sim(world, anatomy, 1);
  assert.equal(anatomy.vitals().conscious, false);
  assert.ok(logged(anatomy, 'Huşunu itirdi'), texts(anatomy));
  assert.equal(body.health.tone, 0, 'goes limp');
  sim(world, anatomy, 20);
  assert.equal(anatomy.vitals().conscious, true);
  assert.ok(logged(anatomy, 'Özünə gəldi'), texts(anatomy));
});

test('anatomy: a thrown object hurts by its mass: a light ball does not knock out, a heavy one does', () => {
  for (const [mass, out] of [[1, false], [8, true]]) {
    const { world, anatomy, P } = setup();
    sim(world, anatomy, 0.5);
    const ball = world.addBall(P.head.x + 0.8, P.head.y, 0.1, mass);
    world.setVelocity(ball.particles[0], -12, 0);
    sim(world, anatomy, 1);
    assert.equal(anatomy.vitals().conscious, !out, `a ${mass} kg ball at 12 m/s: ${texts(anatomy)}`);
  }
});

test('anatomy: a shot through the heart stops it; without help the subject passes out and dies', () => {
  const { world, body, anatomy } = setup();
  sim(world, anatomy, 0.5);
  const heart = body.organAt(body.part('chest'), 'heart');
  const shot = anatomy.shoot(FRONT, heart.y, -1, 0);
  const chest = shot.hits.find((h) => h.part.id === 'chest');
  assert.ok(chest && chest.organs.includes('heart'), shot.hits.map((h) => `${h.part.id}:${h.organs}`).join());
  sim(world, anatomy, 0.2);
  assert.ok(logged(anatomy, 'Ürək dayandı'), texts(anatomy));
  assert.equal(anatomy.vitals().pulse, 0);
  sim(world, anatomy, 15);
  assert.equal(anatomy.vitals().conscious, false);
  sim(world, anatomy, 45);
  assert.equal(anatomy.vitals().dead, true);
  assert.ok(logged(anatomy, 'Həyat əlamətləri yoxdur'), texts(anatomy));
});

test('anatomy: healing the chest in time restarts the heart', () => {
  const { world, body, anatomy } = setup();
  sim(world, anatomy, 0.5);
  anatomy.shoot(FRONT, body.organAt(body.part('chest'), 'heart').y, -1, 0);
  sim(world, anatomy, 4);
  anatomy.healPart('chest');
  sim(world, anatomy, 0.5);
  assert.ok(logged(anatomy, 'Reanimasiya uğurlu oldu'), texts(anatomy));
  assert.ok(anatomy.vitals().pulse > 0);
  sim(world, anatomy, 20);
  const v = anatomy.vitals();
  assert.equal(v.dead, false);
  assert.equal(v.conscious, true);
});

test('anatomy: a shot through the brain is fatal at once', () => {
  const { world, body, anatomy } = setup();
  sim(world, anatomy, 0.5);
  anatomy.shoot(FRONT, body.organAt(body.part('head'), 'brain').y, -1, 0);
  sim(world, anatomy, 0.1);
  const v = anatomy.vitals();
  assert.equal(v.dead, true);
  assert.equal(v.pulse, 0);
  assert.equal(v.breathing, 0);
  assert.ok(logged(anatomy, 'Kəllə sındı'), texts(anatomy));
  assert.ok(logged(anatomy, 'Həyat əlamətləri yoxdur'), texts(anatomy));
});

test('anatomy: a shot along the front of the thigh passes beside the femur; one across it breaks it', () => {
  const { world, body, anatomy, P } = setup();
  sim(world, anatomy, 0.5);
  const thigh = body.part('thighL');
  const f = body.frame(thigh);
  // From just above the knee up along the thigh, 4.5 cm in front of the bone.
  anatomy.shoot(P.kneeL.x + f.fx * 0.045, P.kneeL.y + f.fy * 0.045, -f.ax, -f.ay, { range: 0.4 });
  assert.deepEqual(anatomy.fractures(), []);
  anatomy.shoot(FRONT, body.boneAt(thigh).y, -1, 0);
  assert.deepEqual(anatomy.fractures(), ['Sol bud sümüyü']);
});

test('anatomy: a shot across the near thigh goes through it alone and leaves an entry and an exit hole', () => {
  const { world, body, anatomy } = setup();
  sim(world, anatomy, 0.5);
  const shot = anatomy.shoot(FRONT, body.boneAt(body.part('thighL')).y, -1, 0);
  assert.deepEqual(shot.hits.map((h) => h.part.id), ['thighL']);
  assert.equal(shot.exited, true);
  const holes = anatomy.partState('thighL').marks.filter((m) => m.kind === 'hole');
  assert.equal(holes.length, 2);
  assert.equal(holes.filter((m) => m.exit).length, 1);
  assert.equal(anatomy.partState('thighR').marks.length, 0, 'the far leg is untouched');
});

test('anatomy: a bullet that runs out of energy stays in the body', () => {
  const { world, anatomy, P } = setup();
  sim(world, anatomy, 0.5);
  // Straight down through the top of the head, along the spine.
  const shot = anatomy.shoot(P.head.x, P.head.y - 0.5, 0, 1);
  assert.equal(shot.stopped, true);
  assert.equal(shot.exited, false);
  assert.ok(shot.end.y > P.head.y - 0.11 && shot.end.y < P.pelvis.y, `stopped at y=${shot.end.y}`);
});

test('anatomy: a broken neck with a spinal cord injury paralyses the whole body and stops breathing', () => {
  const { world, body, anatomy } = setup();
  sim(world, anatomy, 0.5);
  anatomy.hit('neck', 13);
  sim(world, anatomy, 0.2);
  const v = anatomy.vitals();
  assert.equal(v.paralysis, 'full');
  assert.equal(v.breathing, 0);
  for (const text of ['Boyun fəqərələri sındı', 'Onurğa beyni zədələndi', 'Tənəffüs dayandı']) {
    assert.ok(logged(anatomy, text), `${text}: ${texts(anatomy)}`);
  }
  for (const [region, value] of Object.entries(body.health.regions)) assert.equal(value, 0, region);
});

test('anatomy: a broken lower back paralyses the legs, not the arms or the breathing', () => {
  const { world, body, anatomy } = setup();
  sim(world, anatomy, 0.5);
  anatomy.hit('abdomen', 15);
  sim(world, anatomy, 0.2);
  const v = anatomy.vitals();
  assert.equal(v.paralysis, 'legs');
  assert.ok(v.breathing > 0);
  assert.equal(body.health.regions.legL, 0);
  assert.equal(body.health.regions.legR, 0);
  assert.equal(body.health.regions.armL, 1);
  assert.equal(body.canStand(), false);
});

test('anatomy: an explosion nearby hurts the lungs and throws the subject down', () => {
  const { world, body, anatomy, P } = setup();
  sim(world, anatomy, 0.5);
  anatomy.blast(P.chest.x + 0.8, P.chest.y, { radius: 2.5, power: 14 });
  const seen = new Set();
  sim(world, anatomy, 2, () => seen.add(body.state));
  assert.ok(organ(anatomy, 'lungs') < 0.8, `lungs ${organ(anatomy, 'lungs')}`);
  assert.ok(logged(anatomy, 'Partlayış'), texts(anatomy));
  assert.ok(seen.has('down'), [...seen].join());
});

test('anatomy: healing everything brings the subject back, even after death', () => {
  const { world, body, anatomy } = setup();
  sim(world, anatomy, 0.5);
  anatomy.shoot(FRONT, body.organAt(body.part('head'), 'brain').y, -1, 0);
  anatomy.hit('thighL', 14);
  sim(world, anatomy, 1);
  assert.equal(anatomy.vitals().dead, true);
  anatomy.healAll();
  sim(world, anatomy, 0.5);
  const v = anatomy.vitals();
  assert.equal(v.dead, false);
  assert.equal(v.conscious, true);
  assert.ok(v.pulse > 0 && v.breathing > 0);
  assert.deepEqual(anatomy.fractures(), []);
  assert.ok(anatomy.organs().every((o) => o.health === 1));
  assert.equal(anatomy.partState('head').marks.length, 0);
  assert.ok(logged(anatomy, 'Reanimasiya uğurlu oldu'), texts(anatomy));
});

test('anatomy: the same event twice in a row is one log line with a count', () => {
  const { world, body, anatomy } = setup();
  sim(world, anatomy, 0.5);
  const y = body.boneAt(body.part('thighL')).y;
  anatomy.shoot(FRONT, y, -1, 0);
  anatomy.shoot(FRONT, y, -1, 0);
  const shots = anatomy.log.filter((e) => e.text.startsWith('Güllə'));
  assert.equal(shots.length, 1, texts(anatomy));
  assert.equal(shots[0].count, 2);
});

// ---------- what the lab reads for blood ----------

test('anatomy: each blow is reported once, with where it landed, how hard and which way', () => {
  const { anatomy, body } = setup();
  anatomy.hit('thighL', 12, 6.1, 7, 1, 0);
  const blows = anatomy.takeBlows();
  assert.equal(blows.length, 1);
  const [b] = blows;
  assert.equal(b.part, body.part('thighL'));
  assert.deepEqual([b.v, b.x, b.y, b.dx, b.dy], [12, 6.1, 7, 1, 0]);
  assert.deepEqual(anatomy.takeBlows(), [], 'only once');
  anatomy.hit('thighL', 2);
  assert.deepEqual(anatomy.takeBlows(), [], 'too soft to bruise, too soft to tell');
});

test('anatomy: a blow that breaks a bone says so, once', () => {
  const { anatomy } = setup();
  anatomy.hit('shinL', 14);
  assert.equal(anatomy.takeBlows()[0].broke, true);
  anatomy.hit('shinL', 14);
  assert.equal(anatomy.takeBlows()[0].broke, false, 'it was broken already');
});

test('anatomy: landings and blasts are reported too, pointing away from what was hit', () => {
  const { world, anatomy, body, P } = setup({ ground: 2 });
  let landing = null;
  sim(world, anatomy, 2, () => {
    landing ||= anatomy.takeBlows().find((b) => b.part.id.startsWith('foot') || b.part.id.startsWith('shin'));
  });
  assert.ok(landing, 'the landing was reported');
  assert.ok(landing.dy < -0.9, `up, away from the floor: ${landing.dx}, ${landing.dy}`);
  anatomy.takeBlows();
  anatomy.blast(P.chest.x - 0.3, P.chest.y);
  const chest = anatomy.takeBlows().find((b) => b.part === body.part('chest'));
  assert.ok(chest && chest.dx > 0.5, 'pushed away from the blast');
});

test('anatomy: a bullet hole remembers when it was made, and the pulse can be read', () => {
  const { world, body, anatomy } = setup();
  sim(world, anatomy, 0.5);
  const made = anatomy.now();
  near(made, 0.5, 1e-9, 'the clock');
  anatomy.shoot(FRONT, body.boneAt(body.part('thighL')).y, -1, 0);
  const holes = anatomy.partState('thighL').marks.filter((m) => m.kind === 'hole');
  assert.equal(holes.length, 2);
  assert.ok(holes.every((m) => m.t === made));
  assert.equal(anatomy.pulse(), anatomy.vitals().pulse);
  assert.ok(anatomy.pulse() > 0);
});
