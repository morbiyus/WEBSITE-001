// Human Anatomy AZE: the camera. What part of the room the picture shows, and that the
// figure, and whatever the player needs, is always in it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLab, SCENE_IDS } from '../js/games/anatomy/lab.js';
import { CLOSE, chooseView, contain, createCamera, figureBox, holds, toScreen, toWorld, wholeRoom } from '../js/games/anatomy/camera.js';

const ROOM = { width: 9, height: 5.625 };
const SCREENS = ['wide', 'narrow'];
const near = (actual, expected, tol, what) => assert.ok(Math.abs(actual - expected) <= tol, `${what}: ${actual} vs ${expected} ± ${tol}`);
const closest = (room) => room.width / CLOSE;

/** Numbers in [0, 1), the same on every run. */
function dice(seed) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
}

function inRoom(view, room, what) {
  near(view.h / view.w, room.height / room.width, 1e-9, `${what}: the room's shape`);
  assert.ok(view.x >= -1e-9 && view.y >= -1e-9, `${what}: not past the left wall or the ceiling`);
  assert.ok(view.x + view.w <= room.width + 1e-9 && view.y + view.h <= room.height + 1e-9, `${what}: not past the right wall or the floor`);
  assert.ok(view.w >= closest(room) - 1e-9 && view.w <= room.width + 1e-9, `${what}: not too close, nor too far`);
}

const labOf = (scene, screen = 'wide') => createLab({ scene, screen, aspect: 1.6, random: () => 0.5 });

/** Plays the lab and the camera for some seconds at 60 frames a second, with the pointer's doings, if any. */
function play(lab, camera, seconds, input = () => ({}), each = () => {}) {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    const options = input(i);
    lab.step(1 / 60);
    const view = camera.update(1 / 60, lab, options);
    if (options.hold) {
      const p = toWorld(view, options.hold.width, options.hold.px, options.hold.py);
      lab.world.moveGrab(p.x, p.y);
    }
    each(view, i);
  }
}

const shove = (lab, vx, vy) => {
  for (const p of lab.body.obj.particles) lab.world.setVelocity(p, vx, vy);
};

// ---------- points ----------

test('a point of the room comes back from the screen unchanged, whatever the view', () => {
  const rnd = dice(7);
  for (let i = 0; i < 200; i++) {
    const w = closest(ROOM) + rnd() * (ROOM.width - closest(ROOM));
    const view = { x: rnd() * (ROOM.width - w), y: rnd() * 2, w, h: w * 0.625 };
    const width = 200 + rnd() * 1800;
    const [x, y] = [rnd() * ROOM.width, rnd() * ROOM.height];
    const at = toScreen(view, width, x, y);
    const back = toWorld(view, width, at.x, at.y);
    near(back.x, x, 1e-9, 'x');
    near(back.y, y, 1e-9, 'y');
  }
});

test('the corners of the picture are the corners of the view', () => {
  const view = { x: 2, y: 1, w: 5, h: 3.125 };
  assert.deepEqual(toWorld(view, 800, 0, 0), { x: 2, y: 1 });
  assert.deepEqual(toWorld(view, 800, 800, 500), { x: 7, y: 4.125 });
});

// ---------- choosing the view ----------

test('a chosen view holds what is needed, keeps the room\'s shape and never shows past a wall', () => {
  const rnd = dice(11);
  for (let i = 0; i < 500; i++) {
    const x0 = rnd() * 10 - 0.5;
    const y0 = rnd() * 6 - 0.5;
    const box = { x0, y0, x1: x0 + rnd() * 6, y1: y0 + rnd() * 4 };
    const view = chooseView(ROOM, box, { x: rnd() * 9, y: rnd() * 5.6 });
    inRoom(view, ROOM, `view ${i}`);
    const inside = {
      x0: Math.min(ROOM.width, Math.max(0, box.x0)), x1: Math.min(ROOM.width, Math.max(0, box.x1)),
      y0: Math.min(ROOM.height, Math.max(0, box.y0)), y1: Math.min(ROOM.height, Math.max(0, box.y1)),
    };
    assert.ok(holds(view, inside), `view ${i} holds its box`);
  }
});

test('it comes as close as it can, and stops at the walls', () => {
  const small = (x, y) => ({ x0: x - 0.3, x1: x + 0.3, y0: y - 0.9, y1: y + 0.9 });
  const middle = chooseView(ROOM, small(4.5, 2.8), { x: 4.5, y: 2.8 });
  near(middle.w, closest(ROOM), 1e-9, 'the closest view');
  assert.ok(middle.x > 0 && middle.x + middle.w < ROOM.width, 'free of both walls');
  assert.equal(chooseView(ROOM, small(0.4, 4), { x: 0.4, y: 4 }).x, 0, 'at the left wall');
  const right = chooseView(ROOM, small(8.7, 5), { x: 8.7, y: 5 });
  near(right.x + right.w, ROOM.width, 1e-9, 'at the right wall');
  near(right.y + right.h, ROOM.height, 1e-9, 'at the floor');
  assert.deepEqual(chooseView(ROOM, { x0: -0.1, x1: 9.1, y0: 2, y1: 5 }, { x: 4, y: 4 }), wholeRoom(ROOM), 'two ends of the room need all of it');
});

test('a view gives way only as far as it must', () => {
  const w = closest(ROOM);
  const view = { x: 1, y: 1, w, h: w * 0.625 };
  assert.equal(contain(ROOM, view, { x0: 2, x1: 3, y0: 2, y1: 3 }), view, 'nothing to do');
  const moved = contain(ROOM, view, { x0: 2, x1: view.x + w + 0.5, y0: 2, y1: 3 });
  near(moved.w, w, 1e-9, 'moved, not widened');
  near(moved.x, 1.5, 1e-9, 'by just what was missing');
  near(moved.y, 1, 1e-9, 'and not up or down');
  const wide = contain(ROOM, view, { x0: 1, x1: 7, y0: 2, y1: 3 });
  near(wide.w, 6, 1e-9, 'widened when moving is not enough');
  inRoom(wide, ROOM, 'widened');
});

// ---------- following the figure ----------

test('at rest the figure stands 1.85 times as large as in the whole room, in every scene', () => {
  for (const scene of SCENE_IDS) {
    for (const screen of SCREENS) {
      const lab = labOf(scene, screen);
      const camera = createCamera();
      camera.start(lab, { overview: true });
      assert.deepEqual(camera.view, wholeRoom(lab.world), 'a new room is shown whole at first');
      play(lab, camera, 6);
      near(camera.view.w, closest(lab.world), 1e-3, `${scene}, ${screen}`);
      const still = camera.view;
      play(lab, camera, 2);
      assert.deepEqual(camera.view, still, `${scene}, ${screen}: and the picture does not stir`);
    }
  }
});

test('thrown about, the figure never leaves the picture, gliding or cutting', () => {
  for (const scene of SCENE_IDS) {
    for (const screen of SCREENS) {
      for (const still of [false, true]) {
        for (const [vx, vy] of [[9, -5], [-8, -7], [16, -3], [3, -13]]) {
          const lab = labOf(scene, screen);
          const camera = createCamera();
          camera.start(lab);
          const what = `${scene}, ${screen}, thrown at ${vx}, ${vy}${still ? ', reduced motion' : ''}`;
          play(lab, camera, 0.5, () => ({ still }));
          shove(lab, vx, vy);
          play(lab, camera, 5, () => ({ still }), (view, i) => {
            inRoom(view, lab.world, `${what}, frame ${i}`);
            const box = figureBox(lab.body);
            for (const [side, size] of [['x', lab.world.width], ['y', lab.world.height]]) {
              box[`${side}0`] = Math.max(0, box[`${side}0`]);
              box[`${side}1`] = Math.min(size, box[`${side}1`]);
            }
            assert.ok(holds(view, box), `${what}, frame ${i}: the figure is in the picture`);
          });
        }
      }
    }
  }
});

test('with reduced motion the picture stays still or cuts, and never glides', () => {
  const lab = labOf('tower');
  const camera = createCamera();
  camera.start(lab);
  play(lab, camera, 1, () => ({ still: true }));
  shove(lab, 6, -4);
  const cuts = [];
  let last = camera.view;
  play(lab, camera, 12, () => ({ still: true }), (view, i) => {
    if (view !== last && (view.x !== last.x || view.y !== last.y || view.w !== last.w)) cuts.push(i);
    last = view;
  });
  assert.ok(cuts.length >= 1 && cuts.length <= 6, `${cuts.length} cuts for a fall, a landing and getting up`);
  for (let i = 1; i < cuts.length; i++) assert.ok(cuts[i] - cuts[i - 1] > 12, `cuts at frames ${cuts}: not one right after another`);
});

test('the pace of the frames does not change where the camera goes', () => {
  const after = (fps) => {
    const lab = labOf('lab');
    const camera = createCamera();
    camera.start(lab, { overview: true });
    for (let i = 0; i < 1.5 * fps; i++) camera.update(1 / fps, lab);
    return camera.view;
  };
  near(after(30).w, after(120).w, 0.12, 'the same width on the way in');
});

// ---------- tools ----------

test('the picture stays put while the player aims', () => {
  const lab = labOf('lab');
  const camera = createCamera();
  camera.start(lab);
  play(lab, camera, 1);
  const before = camera.view;
  play(lab, camera, 2, () => ({ tool: 'pistol', drag: true }));
  assert.deepEqual(camera.view, before);
});

test('the picture stays put while the player aims, also when the whole room has just been asked for', () => {
  const lab = labOf('tower');
  const camera = createCamera();
  camera.start(lab);
  play(lab, camera, 1);
  play(lab, camera, 0.1, () => ({ whole: true }));
  const { x, w } = camera.view;
  assert.ok(w < lab.world.width - 1, 'it is still on its way');
  play(lab, camera, 1, () => ({ tool: 'kure', whole: true, drag: true }));
  near(camera.view.x, x, 1e-9, 'x');
  near(camera.view.w, w, 1e-9, 'width');
  play(lab, camera, 4, () => ({ whole: true }));
  near(camera.view.w, lab.world.width, 0.005, 'and goes on when the pointer is up');
});

/** Takes the figure by the chest, as a pointer on a canvas 800 px wide would. */
function takeHold(lab, camera) {
  const { chest } = lab.body.points;
  const at = toScreen(camera.view, 800, chest.x, chest.y);
  const hit = lab.world.pick(chest.x, chest.y, 0.05);
  lab.world.grab(hit.shape, hit.s, chest.x, chest.y);
  return { width: 800, px: at.x, py: at.y };
}

test('a hand that stands still holds still, also at the edge of the picture', () => {
  for (const scene of SCENE_IDS) {
    for (const screen of SCREENS) {
      for (const still of [false, true]) {
        for (const edge of [0.05, 0.85, 0.93, 0.99]) {
          const what = `${scene}, ${screen}, held at ${edge}${still ? ', reduced motion' : ''}`;
          const lab = labOf(scene, screen);
          const camera = createCamera();
          camera.start(lab);
          play(lab, camera, 1, () => ({ still }));
          const hold = takeHold(lab, camera);
          const from = hold.px;
          play(lab, camera, 1, (i) => {
            hold.px = from + (800 * edge - from) * Math.min(1, i / 50);
            return { drag: true, hold, still };
          });
          play(lab, camera, 1.5, () => ({ drag: true, hold, still }));
          const { tx, ty } = lab.world.grabbed;
          play(lab, camera, 4, () => ({ drag: true, hold, still }), (view, i) => {
            near(lab.world.grabbed.tx, tx, 0.02, `${what}, frame ${i}: across`);
            near(lab.world.grabbed.ty, ty, 0.02, `${what}, frame ${i}: up and down`);
          });
        }
      }
    }
  }
});

test('every side of the room can be reached by a hand that stays on the canvas', () => {
  for (const scene of SCENE_IDS) {
    const lab = labOf(scene);
    const { width: w, height: h } = lab.world;
    const camera = createCamera();
    camera.start(lab);
    play(lab, camera, 1);
    const hold = takeHold(lab, camera);
    for (const [fx, fy, x, y] of [[1, 0.5, w, null], [0.5, 0, null, 0], [0, 0.5, 0, null]]) {
      const from = { ...hold };
      play(lab, camera, 4, (i) => {
        const k = Math.min(1, i / 120);
        hold.px = from.px + (800 * fx - from.px) * k;
        hold.py = from.py + ((800 * fy * h) / w - from.py) * k;
        return { drag: true, hold };
      }, (view, i) => inRoom(view, lab.world, `${scene}, frame ${i}`));
      assert.ok(lab.world.grabbed, `${scene}: still in hand`);
      const at = toWorld(camera.view, 800, hold.px, hold.py);
      if (x !== null) near(at.x, x, 0.02, `${scene}: across`);
      if (y !== null) near(at.y, y, 0.02, `${scene}: up`);
    }
  }
});

test('a thing thrown away from the figure is not lost sight of', () => {
  for (const scene of SCENE_IDS) {
    for (const screen of SCREENS) {
      for (const still of [false, true]) {
        for (const kind of ['kure', 'top', 'qutu']) {
          for (const [dx, dy] of [[1.2, -0.4], [1.6, 0], [0.5, -1.2]]) {
            const lab = labOf(scene, screen);
            const camera = createCamera();
            camera.start(lab);
            play(lab, camera, 1, () => ({ tool: kind, still }));
            const { x, y, w, h } = camera.view;
            const from = { x: x + w * 0.65, y: y + h * 0.35 };
            lab.spawn(kind, from, { x: from.x + dx, y: from.y + dy });
            const obj = lab.world.objects.find((o) => o !== lab.body.obj);
            play(lab, camera, 4, () => ({ tool: kind, still }), (view, i) => {
              if (!lab.world.objects.includes(obj)) return;
              const p = obj.particles[0];
              const moving = Math.hypot(p.x - p.px, p.y - p.py) * 60 > 0.2;
              if (moving) assert.ok(holds(view, { x0: p.x, x1: p.x, y0: p.y, y1: p.y }), `${scene}, ${screen}, ${kind} thrown ${dx}, ${dy}${still ? ', reduced motion' : ''}, frame ${i}`);
            });
          }
        }
      }
    }
  }
});

test('the eraser does not make the next thing slide away from under the pointer', () => {
  const lab = labOf('lab');
  const camera = createCamera();
  camera.start(lab);
  for (const x of [4.6, 5.2, 5.8, 6.4]) lab.spawn('kure', { x, y: 4.9 });
  play(lab, camera, 6, () => ({ tool: 'erase' }));
  const before = camera.view;
  const last = lab.world.objects.at(-1).particles[0];
  assert.ok(lab.erase(last.x, last.y), 'one is gone');
  play(lab, camera, 3, () => ({ tool: 'erase' }));
  assert.deepEqual(camera.view, before);
  play(lab, camera, 4, () => ({ tool: 'pistol' }));
  near(camera.view.w, closest(lab.world), 1e-3, 'another tool frames the figure again');
});

test('things lying far off are in the picture for the tools that pick them up', () => {
  const lab = labOf('lab');
  const camera = createCamera();
  camera.start(lab);
  lab.spawn('kure', { x: 6.3, y: 4.5 });
  play(lab, camera, 6, () => ({ tool: 'grab' }));
  const ball = lab.world.objects.find((o) => o !== lab.body.obj).particles[0];
  const box = { x0: ball.x, x1: ball.x, y0: ball.y, y1: ball.y };
  assert.ok(holds(camera.view, box), 'for the hand');
  play(lab, camera, 6, () => ({ tool: 'pistol' }));
  near(camera.view.w, closest(lab.world), 1e-3, 'the pistol needs only the figure');
});

test('the whole room can be asked for, and left again', () => {
  const lab = labOf('stairs');
  const camera = createCamera();
  camera.start(lab);
  play(lab, camera, 4, () => ({ whole: true }));
  near(camera.view.w, lab.world.width, 0.005, 'all of it');
  play(lab, camera, 6);
  near(camera.view.w, closest(lab.world), 1e-3, 'close again');
});

test('the whole room can be left in a pause, in which nothing comes to rest', () => {
  for (const still of [false, true]) {
    const lab = labOf('stairs');
    const camera = createCamera();
    camera.start(lab);
    play(lab, camera, 1, () => ({ still }));
    shove(lab, 4, -4);
    play(lab, camera, 0.2, () => ({ still }));
    const paused = (seconds, whole) => { for (let i = 0; i < seconds * 60; i++) camera.update(1 / 60, lab, { played: 0, whole, still }); };
    paused(4, true);
    near(camera.view.w, lab.world.width, 0.005, 'the whole room');
    paused(4, false);
    assert.ok(camera.view.w < lab.world.width - 1, `closer again, ${camera.view.w} m wide`);
  }
});

test('a room built afresh stays whole if the whole room was asked for', () => {
  const lab = labOf('tower');
  const camera = createCamera();
  camera.start(lab, { whole: true });
  play(lab, camera, 2, () => ({ whole: true }), (view) => assert.equal(view.w, lab.world.width));
});

test('a figure lying at the foot of the tower or the stairs can be lifted back to the top', () => {
  for (const [scene, screen, still] of [['tower', 'wide', false], ['tower', 'narrow', false], ['tower', 'wide', true], ['stairs', 'wide', false], ['stairs', 'narrow', false]]) {
    const what = `${scene}, ${screen}${still ? ', reduced motion' : ''}`;
    const lab = labOf(scene, screen);
    const camera = createCamera();
    camera.start(lab);
    play(lab, camera, 1, () => ({ still }));
    shove(lab, scene === 'tower' ? 5 : 12, 0);
    play(lab, camera, 8, () => ({ still }));
    const { chest } = lab.body.points;
    assert.ok(chest.y > lab.stand.ground + 0.5, `${what}: it has come down`);
    const width = 800;
    const height = (width * lab.world.height) / lab.world.width;
    const at = toScreen(camera.view, width, chest.x, chest.y);
    const hit = lab.world.pick(chest.x, chest.y, 0.05);
    lab.world.grab(hit.shape, hit.s, chest.x, chest.y);
    const hold = { width, px: at.x, py: at.y };
    // The pointer, never leaving the canvas, goes up and then over to where the figure first stood.
    const top = height * 0.06;
    play(lab, camera, 2.5, (i) => {
      hold.py = at.y + (top - at.y) * Math.min(1, i / 60);
      return { drag: true, hold, still };
    });
    play(lab, camera, 3, () => {
      const over = toScreen(camera.view, width, lab.stand.x, 0).x - hold.px;
      hold.px += Math.sign(over) * Math.min(Math.abs(over), 6);
      return { drag: true, hold, still };
    });
    const { tx, ty } = lab.world.grabbed;
    near(tx, lab.stand.x, 0.15, `${what}: held over the place`);
    assert.ok(ty < lab.stand.ground - 0.6, `${what}: and above it, at ${ty}`);
    // Then it is let down to where its feet touch, and the player sees on what.
    play(lab, camera, 3, () => {
      if (lab.world.grabbed.ty < lab.stand.ground - 1) hold.py += 2;
      return { drag: true, hold, still };
    });
    assert.ok(holds(camera.view, { x0: lab.stand.x, x1: lab.stand.x, y0: lab.stand.ground, y1: lab.stand.ground }), `${what}: the place is in the picture`);
  }
});
