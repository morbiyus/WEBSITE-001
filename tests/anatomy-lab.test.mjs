// Human Anatomy AZE: the scenes and the tools that act on the figure.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLab, SIZES, SCENE_IDS } from '../js/games/anatomy/lab.js';

const wide = (scene = 'lab') => createLab({ scene, screen: 'wide', random: () => 0.5 });
const run = (lab, seconds, each) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    lab.step(1 / 60);
    each?.();
  }
};
/** The lowest the pelvis gets (largest y) over a run: the figure may get up again after. */
const lowest = (lab, seconds) => {
  let y = -Infinity;
  run(lab, seconds, () => { y = Math.max(y, lab.body.points.pelvis.y); });
  return y;
};
const mid = (part) => ({ x: (part.pa.x + part.pb.x) / 2, y: (part.pa.y + part.pb.y) / 2 });
const shove = (lab, vx, vy) => {
  for (const p of lab.body.obj.particles) lab.world.setVelocity(p, vx, vy);
};
const texts = (lab) => lab.anatomy.log.map((e) => e.text);
const near = (actual, expected, tol, what) => assert.ok(Math.abs(actual - expected) <= tol, `${what}: ${actual} vs ${expected} ± ${tol}`);

// ---------- scenes ----------

test('every scene, on a wide, a narrow or a stretched screen, gives the figure firm ground to stand on', () => {
  for (const scene of SCENE_IDS) {
    for (const [screen, aspect] of [...Object.keys(SIZES).map((k) => [k, 0]), ['wide', 3]]) {
      const lab = createLab({ scene, screen, aspect });
      const start = { ...lab.body.points.pelvis };
      run(lab, 3);
      const what = `${scene} on a ${screen} screen${aspect ? ` stretched to ${lab.world.width} m` : ''}`;
      assert.equal(lab.body.state, 'standing', what);
      near(lab.body.points.pelvis.x, start.x, 0.02, `${what} pelvis x`);
      near(lab.body.points.pelvis.y, start.y, 0.05, `${what} pelvis y`);
      assert.deepEqual(lab.anatomy.log, [], `${what}: nothing hurts`);
    }
  }
});

test('a wide room stretches to fill a short, wide screen, from 9 m up to 12 m', () => {
  const widthOf = (opts) => createLab(opts).world.width;
  near(widthOf({ screen: 'wide', aspect: 2 }), 11.25, 1e-9, 'twice as wide as tall');
  assert.equal(widthOf({ screen: 'wide', aspect: 3 }), 12, 'never wider than 12 m');
  assert.equal(widthOf({ screen: 'wide', aspect: 1 }), 9, 'never narrower than the standard room');
  assert.equal(widthOf({ screen: 'narrow', aspect: 2 }), 4.5, 'a phone keeps its room');
  near(widthOf({ scene: 'tower', screen: 'wide', aspect: 2 }), 15, 1e-9, 'the tower, seen from further back');
  assert.equal(createLab({ screen: 'wide', aspect: 2 }).world.height, 5.625);
});

test('a shove sends the figure down the stairs', () => {
  const lab = wide('stairs');
  run(lab, 0.5);
  shove(lab, 3, 0);
  assert.ok(lowest(lab, 5) > lab.stand.ground, 'gets below the landing');
});

test('the tower is a long way down', () => {
  const lab = wide('tower');
  run(lab, 0.5);
  shove(lab, 2.5, -1);
  assert.ok(lowest(lab, 4) > lab.world.height - 0.8, 'lands at the foot of the tower');
  assert.ok(texts(lab).some((t) => t.includes('güclü zərbə')), texts(lab).join(' | '));
});

// ---------- picking ----------

test('pickPart finds the part under a point, within the slop', () => {
  const lab = wide();
  const head = lab.body.points.head;
  assert.equal(lab.pickPart(head.x, head.y, 0.05)?.id, 'head');
  const r = lab.body.part('head').r;
  assert.equal(lab.pickPart(head.x + r + 0.05, head.y, 0.08)?.id, 'head');
  assert.equal(lab.pickPart(head.x + r + 0.05, head.y, 0.02), null);
  assert.equal(lab.pickPart(head.x + 2, head.y, 0.1), null);
});

test('where parts overlap, pickPart takes the one drawn in front', () => {
  const lab = wide();
  // The near upper arm hangs in front of the chest, which is deeper around this point.
  const arm = mid(lab.body.part('upperArmL'));
  assert.equal(lab.pickPart(arm.x, arm.y, 0.05)?.id, 'upperArmL');
});

// ---------- strike ----------

test('a long swipe strikes hard and knocks the figure over', () => {
  const lab = wide();
  run(lab, 0.5);
  const from = mid(lab.body.part('chest'));
  const blow = lab.strike(lab.body.part('chest'), from, { x: from.x - 1.5, y: from.y });
  assert.equal(blow.speed, 19);
  assert.ok(texts(lab).some((t) => t.startsWith('Döş qəfəsi: güclü zərbə')), texts(lab).join(' | '));
  run(lab, 2);
  assert.equal(lab.body.state, 'down');
});

test('a tap strikes away from the side it lands on', () => {
  const lab = wide();
  run(lab, 0.5);
  const head = lab.body.points.head;
  const blow = lab.strike(lab.body.part('head'), { x: head.x + 0.05, y: head.y }, null);
  assert.equal(blow.speed, 8);
  assert.ok(lab.world.velocity(head).x < -3, `head pushed left: ${lab.world.velocity(head).x}`);
});

// ---------- the pistol ----------

const chestY = (lab) => mid(lab.body.part('chest')).y;
const partsHit = (shot) => shot.hits.map((hit) => hit.part.id);

test('a dragged shot flies from where the drag began towards where it ended', () => {
  const lab = wide();
  run(lab, 0.5);
  const from = { x: lab.body.points.chest.x + 3, y: chestY(lab) };
  const shot = lab.fire(from, { x: from.x - 1, y: from.y });
  assert.deepEqual(shot.origin, from);
  assert.ok(partsHit(shot).includes('chest'), partsHit(shot).join());
});

test('a tap away from the figure fires at its chest', () => {
  const lab = wide();
  run(lab, 0.5);
  const from = { x: lab.body.points.chest.x + 3, y: chestY(lab) - 0.6 };
  const shot = lab.fire(from, null);
  assert.ok(partsHit(shot).includes('chest'), partsHit(shot).join());
});

test('a tap on the figure fires at that spot from the front', () => {
  const lab = wide();
  run(lab, 0.5);
  const at = mid(lab.body.part('thighL'));
  const shot = lab.fire(at, null);
  assert.ok(shot.origin.x > at.x + 1, 'fired from in front');
  near(shot.origin.y, at.y, 1e-9, 'level with the spot');
  assert.deepEqual(partsHit(shot), ['thighL']);
});

// ---------- objects ----------

const objectsOf = (lab) => lab.world.objects.filter((o) => o !== lab.body.obj);

test('a thrown object flies the way it was dragged, as fast as the drag was long', () => {
  const lab = wide();
  const ball = lab.spawn('kure', { x: 3, y: 3 }, { x: 4, y: 3 });
  const p = ball.particles[0];
  assert.equal(ball.mass, 8);
  near(lab.world.velocity(p).x, 6, 1e-6, 'vx');
  near(lab.world.velocity(p).y, 0, 1e-6, 'vy');
  const fast = lab.spawn('top', { x: 3, y: 3 }, { x: 13, y: 3 });
  near(Math.hypot(lab.world.velocity(fast.particles[0]).x, lab.world.velocity(fast.particles[0]).y), 25, 1e-6, 'capped speed');
});

test('an object dropped into the ground starts on top of it', () => {
  const lab = wide();
  const floorTop = lab.world.height - 0.1;
  const ball = lab.spawn('top', { x: 1.5, y: floorTop }, null);
  const p = ball.particles[0];
  assert.ok(p.y + p.r <= lab.stand.ground + 1e-9, `rests above the floor: ${p.y + p.r} vs ${lab.stand.ground}`);
  const box = lab.spawn('qutu', { x: 1.5, y: floorTop }, null);
  assert.ok(Math.max(...box.particles.map((q) => q.y + q.r)) <= lab.stand.ground + 1e-9, 'box above the floor');
});

test('the oldest object goes once there are too many', () => {
  const lab = wide();
  const first = lab.spawn('top', { x: 6, y: 1 }, null);
  for (let i = 0; i < 24; i++) lab.spawn('top', { x: 6, y: 1 }, null);
  assert.equal(objectsOf(lab).length, 24);
  assert.ok(!objectsOf(lab).includes(first));
});

// ---------- platforms ----------

test('a dragged platform spans the drag; a tap places a standard one', () => {
  const lab = wide();
  const a = lab.placePlatform({ x: 5.5, y: 2 }, { x: 7.5, y: 2.4 });
  for (const [k, v] of Object.entries({ x: 5.5, y: 2, w: 2, h: 0.4 })) near(a[k], v, 1e-9, k);
  assert.equal(a.data.user, true);
  const b = lab.placePlatform({ x: 7, y: 3.5 }, null);
  near(b.w, 1.2, 1e-9, 'w'); near(b.h, 0.15, 1e-9, 'h');
  near(b.x + b.w / 2, 7, 1e-9, 'centred x'); near(b.y + b.h / 2, 3.5, 1e-9, 'centred y');
});

test('a platform is never placed on the figure', () => {
  const lab = wide();
  const count = lab.world.rects.length;
  const chest = lab.body.points.chest;
  assert.equal(lab.placePlatform({ x: chest.x - 1, y: chest.y }, { x: chest.x + 1, y: chest.y + 0.2 }), null);
  assert.equal(lab.world.rects.length, count);
});

// ---------- erasing and healing ----------

test('erasing removes objects and your own platforms, never the figure or the room', () => {
  const lab = wide();
  const ball = lab.spawn('top', { x: 7, y: 3 }, null);
  assert.equal(lab.erase(7, 3, 0.05)?.kind, 'object');
  assert.ok(!lab.world.objects.includes(ball));
  const rect = lab.placePlatform({ x: 5.5, y: 2 }, { x: 7.5, y: 2.4 });
  assert.equal(lab.erase(6.5, 2.2, 0.05)?.kind, 'platform');
  assert.ok(!lab.world.rects.includes(rect));
  const head = lab.body.points.head;
  assert.equal(lab.erase(head.x, head.y, 0.05), null);
  assert.ok(lab.world.objects.includes(lab.body.obj));
  const rooms = lab.world.rects.length;
  assert.equal(lab.erase(1, lab.world.height - 0.1, 0.05), null);
  assert.equal(lab.world.rects.length, rooms);
});

test('healing a part mends what is broken in it', () => {
  const lab = wide();
  lab.anatomy.hit('shinL', 14);
  assert.equal(lab.anatomy.partState('shinL').bone.broken, true);
  const at = mid(lab.body.part('shinL'));
  assert.equal(lab.healAt(at.x, at.y, 0.05)?.id, 'shinL');
  assert.equal(lab.anatomy.partState('shinL').bone.broken, false);
  assert.equal(lab.healAt(at.x + 3, at.y, 0.05), null);
});
