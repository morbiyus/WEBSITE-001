// Human Anatomy AZE: blood. Drops fly, land and pool; wounds bleed while the heart beats.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../js/games/anatomy/physics.js';
import { createBlood, BLOOD } from '../js/games/anatomy/blood.js';
import { createLab } from '../js/games/anatomy/lab.js';

const FLOOR_Y = 5;
/** A room with a floor slab on top of y = 5, like the lab's. */
function room(width = 9) {
  const world = new World({ width, height: FLOOR_Y + 0.3 });
  const floor = world.addRect(0, FLOOR_Y, width, 0.3, { look: 'floor' });
  return { world, floor };
}
/** Random numbers from a fixed list, so every run is the same. */
const seq = (...values) => {
  let i = 0;
  return () => values[i++ % values.length];
};
const settle = (blood, seconds, dt = 1 / 60) => {
  for (let i = 0; i < Math.round(seconds / dt); i++) blood.step(dt);
};
const near = (actual, expected, tol, what) => assert.ok(Math.abs(actual - expected) <= tol, `${what}: ${actual} vs ${expected} ± ${tol}`);

// ---------- drops and stains ----------

test('blood: a spray throws its drops the way it is aimed, within its spread', () => {
  const { world } = room();
  const blood = createBlood(world, { random: seq(0, 0.2, 0.4, 0.6, 0.8, 0.999) });
  blood.spray(2, 2, 3, 0, { count: 24, speed: 4, spread: 0.3 });
  assert.equal(blood.drops.length, 24);
  assert.equal(blood.made, 24);
  const angles = new Set();
  for (const d of blood.drops) {
    assert.deepEqual([d.x, d.y], [2, 2], 'from where it sprays');
    const angle = Math.atan2(d.vy, d.vx);
    assert.ok(Math.abs(angle) <= 0.3 + 1e-9, `angle ${angle}`);
    const speed = Math.hypot(d.vx, d.vy);
    assert.ok(speed >= 0.4 * 4 && speed <= 1.25 * 4, `speed ${speed}`);
    angles.add(angle.toFixed(4));
  }
  assert.ok(angles.size > 1, 'the drops fan out');

  blood.spray(2, 2, 0, -1, { count: 6, speed: 4, spread: 0.2 });
  for (const d of blood.drops.slice(-6)) assert.ok(d.vy < 0 && Math.abs(d.vx) < -d.vy, 'aimed up, it goes up');
});

test('blood: drops fall and land on the floor as stains on its top', () => {
  const { world, floor } = room();
  const blood = createBlood(world, { random: seq(0.5) });
  blood.spray(3, 4, 1, -1, { count: 1, speed: 3, spread: 0 });
  const { vx, vy } = blood.drops[0];
  settle(blood, 2);
  assert.equal(blood.drops.length, 0, 'all landed');
  assert.equal(blood.stains.length, 1);
  const stain = blood.stains[0];
  assert.equal(stain.rect, floor);
  assert.equal(stain.side, 'top');
  near(stain.y, FLOOR_Y, 1e-9, 'on the surface');
  // Where a thrown drop comes down: y = 4 + vy t + g t² / 2 = 5.
  const g = world.gravity;
  const t = (-vy + Math.sqrt(vy * vy + 2 * g * (FLOOR_Y - 4))) / g;
  near(stain.x, 3 + vx * t, 0.03, 'where it came down');
  assert.ok(stain.r > 0, 'it has a size');
});

test('blood: a fast drop does not pass through a thin platform', () => {
  const { world } = room();
  const shelf = world.addRect(2, 3, 2, 0.04, { user: true });
  const blood = createBlood(world, { random: seq(0.5) });
  blood.spray(3, 1, 0, 1, { count: 1, speed: 30, spread: 0 });
  settle(blood, 1, 1 / 20);
  assert.equal(blood.drops.length, 0);
  assert.equal(blood.stains.length, 1);
  assert.equal(blood.stains[0].rect, shelf);
  assert.equal(blood.stains[0].side, 'top');
  near(blood.stains[0].y, 3, 1e-9, 'on the shelf');
});

test('blood: a drop that hits the side of a step stains that side', () => {
  const { world } = room();
  const step = world.addRect(5, 4, 1, 1, { look: 'stairs' });
  const blood = createBlood(world, { random: seq(0.5) });
  blood.spray(4, 4.5, 1, 0, { count: 1, speed: 8, spread: 0 });
  blood.spray(7, 4.5, -1, 0, { count: 1, speed: 8, spread: 0 });
  settle(blood, 1);
  assert.equal(blood.stains.length, 2);
  const [left, right] = [...blood.stains].sort((a, b) => a.x - b.x);
  assert.equal(left.rect, step);
  assert.equal(left.side, 'left');
  near(left.x, 5, 1e-9, 'on its near face');
  assert.ok(left.y > 4.5 && left.y < 4.7, `fell a little on the way: y ${left.y}`);
  assert.equal(right.rect, step);
  assert.equal(right.side, 'right');
  near(right.x, 6, 1e-9, 'on its far face');
});

test('blood: a drop that falls off the end of the floor lands on the bottom of the room', () => {
  const world = new World({ width: 4, height: 3 });
  const blood = createBlood(world, { random: seq(0.5) });
  blood.spray(2, 1, 0, 1, { count: 1, speed: 1, spread: 0 });
  settle(blood, 2);
  assert.equal(blood.stains.length, 1);
  assert.equal(blood.stains[0].rect, null);
  assert.equal(blood.stains[0].side, 'top');
  near(blood.stains[0].y, 3, 1e-9, 'on the bottom');
});

test('blood: a drop that flies out of the room is gone', () => {
  const { world } = room();
  const blood = createBlood(world, { random: seq(0.5) });
  blood.spray(8.9, 1, 1, -0.2, { count: 1, speed: 12, spread: 0 });
  settle(blood, 3);
  assert.equal(blood.drops.length, 0);
  assert.equal(blood.stains.length, 0);
});

test('blood: drops that land on one spot pool into one stain, which stops growing at a limit', () => {
  const { world } = room();
  const blood = createBlood(world, { random: seq(0.5) });
  const drip = (n) => {
    for (let i = 0; i < n; i++) {
      blood.spray(3, 4.9, 0, 1, { count: 1, speed: 0.5, spread: 0 });
      blood.step(1 / 60);
    }
    settle(blood, 0.5);
  };
  drip(1);
  const one = blood.stains[0].r;
  drip(3);
  assert.equal(blood.stains.length, 1, 'one pool');
  near(blood.stains[0].r, 2 * one, 1e-9, 'four drops make a pool twice as wide as one');
  drip(400);
  assert.equal(blood.stains.length, 1, 'still one pool');
  near(blood.stains[0].r, BLOOD.maxPool, 1e-9, 'no wider than the limit');
});

test('blood: stains go with the platform they were on', () => {
  const { world, floor } = room();
  const shelf = world.addRect(2, 3, 2, 0.1, { user: true });
  const blood = createBlood(world, { random: seq(0.5) });
  blood.spray(3, 2.5, 0, 1, { count: 1, speed: 1, spread: 0 });
  blood.spray(7, 4.5, 0, 1, { count: 1, speed: 1, spread: 0 });
  settle(blood, 1);
  assert.equal(blood.stains.length, 2);
  world.removeRect(shelf);
  blood.step(1 / 60);
  assert.equal(blood.stains.length, 1);
  assert.equal(blood.stains[0].rect, floor);
});

test('blood: a wound bleeds at its rate, carrying part of a drop over to the next frame', () => {
  const { world } = room();
  const blood = createBlood(world, { random: seq(0.5) });
  const wound = {};
  for (let i = 0; i < 4; i++) blood.bleed(wound, 3, 3, 2.5, 0.25);
  assert.equal(blood.made, 2, 'two and a half drops make two');
  for (let i = 0; i < 4; i++) blood.bleed(wound, 3, 3, 2.5, 0.25);
  assert.equal(blood.made, 5, 'the half left over counts towards the next');
  const other = {};
  blood.bleed(other, 3, 3, 0.5, 1);
  assert.equal(blood.made, 5, 'another wound keeps its own count');
  blood.bleed(other, 3, 3, 0.5, 1);
  assert.equal(blood.made, 6);
  const drop = blood.drops.at(-1);
  assert.deepEqual([drop.x, drop.y], [3, 3], 'from the wound');
  assert.ok(Math.hypot(drop.vx, drop.vy) < 0.3, 'it drips, it does not spray');
});

test('blood: switched off, it makes no drops and clears what there was', () => {
  const { world } = room();
  const blood = createBlood(world, { random: seq(0.5) });
  blood.spray(3, 4.8, 0, 1, { count: 3, speed: 1, spread: 0 });
  blood.spray(6, 1, 0, -1, { count: 3, speed: 1, spread: 0 });
  settle(blood, 0.3);
  assert.ok(blood.drops.length > 0 && blood.stains.length > 0);
  assert.equal(blood.enabled, true, 'on to begin with');
  blood.enabled = false;
  assert.equal(blood.drops.length, 0);
  assert.equal(blood.stains.length, 0);
  blood.spray(3, 3, 0, 1, { count: 3, speed: 1, spread: 0 });
  blood.bleed({}, 3, 3, 10, 1);
  assert.equal(blood.drops.length, 0);
  blood.enabled = true;
  blood.spray(3, 3, 0, 1, { count: 3, speed: 1, spread: 0 });
  assert.equal(blood.drops.length, 3, 'back on, it sprays again');
});

test('blood: there are never more drops or stains than the limits, and the oldest go first', () => {
  const { world } = room(60);
  const blood = createBlood(world, { random: seq(0.5) });
  blood.spray(1, 1, 0, -1, { count: BLOOD.maxDrops + 50, speed: 1, spread: 0 });
  assert.equal(blood.drops.length, BLOOD.maxDrops);
  blood.clear();
  const n = BLOOD.maxStains + 40;
  for (let i = 0; i < n; i++) blood.spray(0.1 + (i * 59.8) / n, 4.9, 0, 1, { count: 1, speed: 0.5, spread: 0 });
  settle(blood, 0.5);
  assert.equal(blood.stains.length, BLOOD.maxStains);
  assert.ok(blood.stains.every((s) => s.x > 0.1 + (39 * 59.8) / n), 'the first ones went');
});

// ---------- in the lab ----------

const wide = (scene = 'lab') => createLab({ scene, screen: 'wide', random: () => 0.5 });
const run = (lab, seconds) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) lab.step(1 / 60);
};
const mid = (part) => ({ x: (part.pa.x + part.pb.x) / 2, y: (part.pa.y + part.pb.y) / 2 });
/** Fires level at a point from 3 m in front of it. */
const fireAt = (lab, p) => lab.fire({ x: p.x + 3, y: p.y }, { x: p.x, y: p.y });

test('a shot sprays blood on from the exit wound and a little back from the entry', () => {
  const lab = wide();
  run(lab, 0.5);
  const shot = fireAt(lab, mid(lab.body.part('thighL')));
  const hit = shot.hits.find((h) => h.part.id === 'thighL');
  assert.ok(hit?.entry && hit.exit, 'through and through');
  const from = (p) => lab.blood.drops.filter((d) => d.x === p.x && d.y === p.y);
  const back = from(hit.entry);
  const on = from(hit.exit);
  assert.ok(back.length > 0 && on.length > back.length, `${back.length} back, ${on.length} on`);
  assert.ok(back.every((d) => d.vx > 0), 'the entry spatters back towards the gun');
  assert.ok(on.every((d) => d.vx < 0), 'the exit sprays on with the bullet');
});

test('a hard strike draws blood the way of the blow; a tap or a lighter blow only bruises', () => {
  const lab = wide();
  run(lab, 0.5);
  const chest = lab.body.part('chest');
  const c = mid(chest);
  lab.strike(chest, { x: c.x + 0.3, y: c.y }, null);
  assert.equal(lab.blood.made, 0, 'a tap draws no blood');
  const blow = lab.strike(chest, { x: c.x + 0.48, y: c.y }, { x: c.x, y: c.y });
  assert.ok(blow.speed > 8.5 && blow.speed < 9, `just under 9 m/s: ${blow.speed}`);
  assert.equal(lab.blood.made, 0, 'nor does a blow under 9 m/s');
  lab.strike(chest, { x: c.x + 2, y: c.y }, { x: c.x - 0.2, y: c.y });
  assert.ok(lab.blood.made > 0, 'a hard blow does');
  assert.ok(lab.blood.drops.every((d) => d.vx < 0), 'and it flies the way of the blow');
});

test('a heavy box thrown at the figure draws blood where it hits', () => {
  const lab = wide();
  run(lab, 0.5);
  const c = mid(lab.body.part('chest'));
  lab.spawn('qutu', { x: c.x + 1.2, y: c.y }, { x: c.x - 9, y: c.y });
  for (let i = 0; i < 30 && lab.blood.made === 0; i++) lab.step(1 / 60);
  assert.ok(lab.blood.made > 0, 'it drew blood');
  assert.ok(lab.blood.drops.every((d) => d.vx > 0), 'out of the side it hit, towards the box');
});

test('a blast right by the figure draws blood', () => {
  const lab = wide();
  run(lab, 0.5);
  const c = lab.body.points.chest;
  lab.blast(c.x, c.y);
  assert.ok(lab.blood.made > 0);
  assert.ok(lab.anatomy.log.some((e) => e.text.startsWith('Partlayış')), 'it is the blast that did it');
});

test('open wounds drip while the heart beats', () => {
  const lab = wide();
  run(lab, 0.5);
  fireAt(lab, mid(lab.body.part('thighL')));
  const sprayed = lab.blood.made;
  run(lab, 2);
  const dripped = lab.blood.made - sprayed;
  assert.ok(dripped >= 4, `${dripped} drops in 2 s`);
});

test('a wound that stops the heart sprays once, then does not bleed', () => {
  const lab = wide();
  run(lab, 0.5);
  const shot = fireAt(lab, lab.body.organAt(lab.body.part('chest'), 'heart'));
  assert.ok(shot.hits.some((h) => h.organs.includes('heart')), 'through the heart');
  const sprayed = lab.blood.made;
  assert.ok(sprayed > 0, 'the shot itself sprays');
  run(lab, 3);
  assert.equal(lab.anatomy.vitals().pulse, 0, 'the heart has stopped');
  assert.equal(lab.blood.made, sprayed, 'no heartbeat, no bleeding');
});

test('wounds bleed less as they clot', () => {
  const lab = wide();
  run(lab, 0.5);
  fireAt(lab, mid(lab.body.part('thighL')));
  const count = (seconds) => {
    const before = lab.blood.made;
    run(lab, seconds);
    return lab.blood.made - before;
  };
  const early = count(2);
  run(lab, 60);
  const late = count(2);
  assert.ok(late < early / 2, `${early} drops at first, ${late} a minute later`);
});

test('healing a wounded part stops its bleeding', () => {
  const lab = wide();
  run(lab, 0.5);
  fireAt(lab, mid(lab.body.part('thighL')));
  run(lab, 0.5);
  const thigh = mid(lab.body.part('thighL'));
  assert.equal(lab.healAt(thigh.x, thigh.y, 0.05)?.id, 'thighL');
  const before = lab.blood.made;
  run(lab, 3);
  assert.equal(lab.blood.made, before);
});

test('with blood switched off, nothing sprays or bleeds', () => {
  const lab = wide();
  lab.blood.enabled = false;
  run(lab, 0.5);
  fireAt(lab, mid(lab.body.part('thighL')));
  const chest = lab.body.part('chest');
  const c = mid(chest);
  lab.strike(chest, { x: c.x + 2, y: c.y }, { x: c.x - 0.2, y: c.y });
  run(lab, 2);
  assert.equal(lab.blood.made, 0);
  assert.equal(lab.blood.stains.length, 0);
});
