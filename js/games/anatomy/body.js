// VAZEDGAME — Human Anatomy AZE: the anatomical figure.
//
// A ragdoll of 14 particles and 14 capsules (the body parts), seen from the
// side and facing right, so its near limbs are the left ones. Each part
// knows its bones and organs in its own frame (along its axis, and towards
// the front or the back), so shots and blows can be traced through them.
// The figure stands, falls and gets back up on its own while its health
// (written by the anatomy model) allows it.

// Standing pose: [x offset, height above the ground] in metres.
const LAYOUT = {
  head: [0.02, 1.62], neck: [0, 1.44], chest: [0, 1.17], pelvis: [0, 0.92],
  elbowL: [0.035, 1.15], handL: [0.09, 0.885], elbowR: [-0.02, 1.15], handR: [0.03, 0.885],
  kneeL: [0.05, 0.49], ankleL: [0.02, 0.062], toeL: [0.19, 0.041],
  kneeR: [-0.01, 0.49], ankleR: [-0.05, 0.062], toeR: [0.12, 0.041],
};

const MASS = {
  head: 5, neck: 9, chest: 13, pelvis: 14, elbowL: 2, elbowR: 2, handL: 1.4, handR: 1.4,
  kneeL: 5.5, kneeR: 5.5, ankleL: 3, ankleR: 3, toeL: 0.7, toeR: 0.7,
};

const FEET = new Set(['ankleL', 'ankleR', 'toeL', 'toeR']);

/** Body parts: the anatomy model keeps a health record for each. */
const PARTS = [
  {
    id: 'head', name: 'Baş', a: 'head', b: 'head', r: 0.105, region: 'neck', frameTo: 'neck',
    shell: { id: 'skull', name: 'Kəllə', chance: 1, threshold: 11 },
    organs: [{ id: 'brain', name: 'Beyin', along: -0.12, off: -0.04, size: 0.068, vital: true }],
  },
  {
    id: 'neck', name: 'Boyun', a: 'head', b: 'neck', r: 0.05, region: 'neck',
    bone: { id: 'cervical', name: 'Boyun fəqərələri', off: -0.3, rad: 0.018, threshold: 10, spinal: 'neck' },
    organs: [],
  },
  {
    id: 'chest', name: 'Döş qəfəsi', a: 'neck', b: 'chest', r: 0.15, region: 'spine',
    bone: { id: 'thoracic', name: 'Onurğa (döş hissəsi)', off: -0.72, rad: 0.022, threshold: 13, spinal: 'thoracic' },
    shell: { id: 'ribs', name: 'Qabırğalar', chance: 0.6, threshold: 10 },
    organs: [
      { id: 'lungs', name: 'Ağciyərlər', along: 0.42, off: -0.08, size: 0.095, vital: true },
      { id: 'heart', name: 'Ürək', along: 0.66, off: 0.3, size: 0.05, vital: true },
    ],
  },
  {
    id: 'abdomen', name: 'Qarın', a: 'chest', b: 'pelvis', r: 0.135, region: 'spine',
    bone: { id: 'lumbar', name: 'Onurğa (bel hissəsi)', off: -0.72, rad: 0.026, threshold: 13, spinal: 'lumbar' },
    organs: [
      { id: 'liver', name: 'Qaraciyər', along: 0.14, off: 0.3, size: 0.06 },
      { id: 'stomach', name: 'Mədə', along: 0.3, off: 0.45, size: 0.042 },
      { id: 'kidneys', name: 'Böyrəklər', along: 0.36, off: -0.46, size: 0.038 },
      { id: 'intestines', name: 'Bağırsaqlar', along: 0.72, off: 0.2, size: 0.075 },
    ],
  },
  ...['L', 'R'].flatMap((side) => {
    const s = side === 'L' ? 'Sol' : 'Sağ';
    return [
      { id: `upperArm${side}`, name: `${s} bazu`, a: 'neck', b: `elbow${side}`, r: 0.048, region: `arm${side}`, side,
        bone: { id: `humerus${side}`, name: `${s} bazu sümüyü`, off: 0, rad: 0.016, threshold: 10 } },
      { id: `forearm${side}`, name: `${s} said`, a: `elbow${side}`, b: `hand${side}`, r: 0.042, region: `arm${side}`, side,
        bone: { id: `ulna${side}`, name: `${s} said sümükləri`, off: 0, rad: 0.014, threshold: 9 } },
      { id: `thigh${side}`, name: `${s} bud`, a: 'pelvis', b: `knee${side}`, r: 0.075, region: `leg${side}`, side,
        bone: { id: `femur${side}`, name: `${s} bud sümüyü`, off: 0, rad: 0.024, threshold: 12 } },
      { id: `shin${side}`, name: `${s} baldır`, a: `knee${side}`, b: `ankle${side}`, r: 0.055, region: `leg${side}`, side,
        bone: { id: `tibia${side}`, name: `${s} baldır sümükləri`, off: 0.2, rad: 0.019, threshold: 10.5 } },
      { id: `foot${side}`, name: `${s} ayaq pəncəsi`, a: `ankle${side}`, b: `toe${side}`, r: 0.04, region: `leg${side}`, side,
        bone: { id: `foot${side}Bones`, name: `${s} pəncə sümükləri`, off: 0, rad: 0.014, threshold: 10 } },
    ];
  }),
].map((p) => ({ organs: [], ...p }));

// Which part a blow at a particle lands on.
const PART_OF_POINT = {
  head: 'head', neck: 'chest', chest: 'chest', pelvis: 'abdomen',
  elbowL: 'upperArmL', elbowR: 'upperArmR', handL: 'forearmL', handR: 'forearmR',
  kneeL: 'thighL', kneeR: 'thighR', ankleL: 'shinL', ankleR: 'shinR', toeL: 'footL', toeR: 'footR',
};

// Joints: [name, a, b, c, flip, min, max, stiffness, region]. Angles are the
// turn from (b - a) to (c - b), clockwise positive (y points down); with
// flip the first segment is (a - b). Bending forward is negative for the
// neck, spine, shoulders, elbows and hips; knees bend positive.
const JOINTS = [
  ['neck', 'head', 'neck', 'chest', false, -0.9, 0.6, 0.06, 'neck'],
  ['spine', 'neck', 'chest', 'pelvis', false, -0.8, 0.35, 0.07, 'spine'],
  ...['L', 'R'].flatMap((s) => [
    [`shoulder${s}`, 'chest', 'neck', `elbow${s}`, true, -3.0, 1.0, 0.012, `arm${s}`],
    [`elbow${s}`, 'neck', `elbow${s}`, `hand${s}`, false, -2.6, 0.02, 0.012, `arm${s}`],
    [`hip${s}`, 'chest', 'pelvis', `knee${s}`, false, -2.2, 0.5, 0.08, `leg${s}`],
    [`knee${s}`, 'pelvis', `knee${s}`, `ankle${s}`, false, 0, 2.5, 0.09, `leg${s}`],
    [`ankle${s}`, `knee${s}`, `ankle${s}`, `toe${s}`, false, null, null, 0.05, `leg${s}`],
  ]),
];

// Balance assist, per substep: a spring and a damper pulling the trunk to
// its standing place, limited to what legs could push (about 2 g); getting
// up is helped harder.
const PD_K = 0.012;
const PD_C = 0.16;
const BALANCE_MAX = 0.0015;
const RISE_MAX = 0.003;
// A standing person can still catch their balance, with a step at most,
// while the capture point (where the centre of mass would come to rest,
// x + v·sqrt(h/g)) stays this close to the feet.
const CAPTURE = 0.4;
// Longer than this in the air (a drop of about 1.75 m) and the body falls.
const AIR_FALL = 0.6;

export function createBody(world, { x, ground }) {
  const bodyGroup = world.nextId++;
  const P = {};
  const radius = {};
  for (const part of PARTS) {
    for (const end of [part.a, part.b]) radius[end] = Math.max(radius[end] || 0, part.r);
  }
  for (const [name, [dx, h]] of Object.entries(LAYOUT)) {
    P[name] = world.addParticle(x + dx, ground - h, {
      mass: MASS[name], radius: radius[name], friction: FEET.has(name) ? 1.1 : 0.7, bounce: 0.05, owner: name,
    });
  }

  const sticks = [];
  const capsules = [];
  const parts = PARTS.map((def) => {
    const part = { ...def, pa: P[def.a], pb: P[def.b], frameP: def.frameTo ? P[def.frameTo] : null };
    if (def.a !== def.b) sticks.push(world.addStick(part.pa, part.pb));
    part.capsule = world.addCapsule(part.pa, part.pb, def.r, { part }, bodyGroup);
    capsules.push(part.capsule);
    return part;
  });
  // The head keeps its distance from the chest so it cannot fold into it.
  sticks.push(world.addStick(P.head, P.chest, { stiffness: 0.3 }));

  const joints = JOINTS.map(([name, a, b, c, flip, min, max, k, region]) => {
    const j = world.addJoint({ name, a: P[a], b: P[b], c: P[c], flip, min: min ?? -Math.PI, max: max ?? Math.PI });
    j.target = world.angleOf(j);
    if (min === null) { j.min = j.target - 0.45; j.max = j.target + 0.75; }
    j.baseK = k;
    j.region = region;
    return j;
  });

  const obj = world.track({ type: 'body', particles: Object.values(P), sticks, joints, capsules });
  const byId = new Map(parts.map((p) => [p.id, p]));
  const capSet = new Set(capsules);

  // Standing heights measured from the ground, as the feet really rest.
  const ankleRest = radius.ankleL;
  const stand = (name) => LAYOUT[name][1] - LAYOUT.ankleL[1] + ankleRest;
  const STAND = { pelvis: stand('pelvis'), neck: stand('neck'), head: stand('head') };
  const supportDx = (LAYOUT.ankleL[0] + LAYOUT.ankleR[0]) / 2;
  // Where each point stands relative to the support (the middle of the ankles).
  const DX = {};
  for (const name of ['pelvis', 'neck', 'head', 'ankleL', 'ankleR']) DX[name] = LAYOUT[name][0] - supportDx;

  const body = {
    points: P,
    parts,
    joints,
    obj,
    state: 'standing',
    health: { conscious: true, tone: 1, regions: { neck: 1, spine: 1, armL: 1, armR: 1, legL: 1, legR: 1 } },
    timers: { air: 0, down: 0, still: 0, rise: 0 },
    riseX: x,
    part: (id) => byId.get(id),
    ownsShape: (shape) => capSet.has(shape),
    partAtPoint: (p) => byId.get(PART_OF_POINT[p.owner]),
    frame,
    organAt,
    boneSegment,
    boneAt: (part) => {
      const s = boneSegment(part);
      return { x: (s.x0 + s.x1) / 2, y: (s.y0 + s.y1) / 2 };
    },
    canStand,
    remove() {
      world.removeObject(obj);
      world.controllers = world.controllers.filter((c) => c !== control);
    },
  };

  /** Origin, unit axis (top to bottom of the part), unit front, length. */
  function frame(part) {
    const a = part.pa;
    if (part.frameP) {
      let ax = part.frameP.x - a.x;
      let ay = part.frameP.y - a.y;
      const l = Math.hypot(ax, ay) || 1;
      ax /= l; ay /= l;
      return { ox: a.x, oy: a.y, ax, ay, fx: ay, fy: -ax, len: part.r, r: part.r };
    }
    const b = part.pb;
    let ax = b.x - a.x;
    let ay = b.y - a.y;
    const len = Math.hypot(ax, ay) || 1e-6;
    ax /= len; ay /= len;
    return { ox: a.x, oy: a.y, ax, ay, fx: ay, fy: -ax, len, r: part.r };
  }

  function organAt(part, id) {
    const o = part.organs.find((g) => g.id === id);
    const f = frame(part);
    return {
      x: f.ox + f.ax * o.along * f.len + f.fx * o.off * f.r,
      y: f.oy + f.ay * o.along * f.len + f.fy * o.off * f.r,
      r: o.size,
    };
  }

  /** The bone as a segment (inside the joints) with its radius. */
  function boneSegment(part) {
    const f = frame(part);
    const bone = part.bone;
    const off = bone ? bone.off * f.r : 0;
    const from = part.frameP ? -0.4 : 0.06;
    const to = part.frameP ? 0.4 : 0.94;
    const cx = f.ox + f.fx * off;
    const cy = f.oy + f.fy * off;
    return {
      x0: cx + f.ax * from * f.len, y0: cy + f.ay * from * f.len,
      x1: cx + f.ax * to * f.len, y1: cy + f.ay * to * f.len,
      rad: bone ? bone.rad : 0,
    };
  }

  function canStand() {
    const H = body.health;
    const R = H.regions;
    return H.conscious && H.tone > 0.5 && R.legL > 0.5 && R.legR > 0.5 && R.spine > 0.5;
  }

  function groundBelow(px, py) {
    let y = world.height;
    for (const hit of world.raycast(px, py, 0, 1, world.height)) {
      if (hit.kind === 'rect') { y = Math.min(y, hit.y); break; }
    }
    return y;
  }

  function pd(p, tx, ty, gain, max) {
    if (p.im === 0) return;
    const vx = p.x - p.px;
    const vy = p.y - p.py;
    let ax = ((tx - p.x) * PD_K - vx * PD_C) * gain;
    let ay = ((ty - p.y) * PD_K - vy * PD_C) * gain;
    const l = Math.hypot(ax, ay);
    if (l > max) { ax *= max / l; ay *= max / l; }
    p.px -= ax;
    p.py -= ay;
  }

  /** How far past the feet the body's momentum would carry it, in metres. */
  function captureOffset(support, h) {
    let m = 0;
    let x = 0;
    let vx = 0;
    for (const p of obj.particles) {
      m += p.mass;
      x += p.mass * p.x;
      vx += p.mass * (p.x - p.px);
    }
    const g = Math.max(world.gravity, 1);
    return x / m - support + (vx / (m * h)) * Math.sqrt(STAND.pelvis / g);
  }

  function control(h) {
    const H = body.health;
    const T = body.timers;
    for (const j of joints) j.k = j.baseK * H.tone * (H.regions[j.region] ?? 1);

    const held = Boolean(world.grabbed && capSet.has(world.grabbed.shape));
    const feet = [P.ankleL, P.toeL, P.ankleR, P.toeR].filter((p) => p.touch && p.tny < -0.5);
    const grounded = feet.length > 0;
    const tilt = Math.atan2(Math.abs(P.neck.x - P.pelvis.x), P.pelvis.y - P.neck.y);
    const speed = Math.hypot(P.pelvis.x - P.pelvis.px, P.pelvis.y - P.pelvis.py) / h;
    const able = canStand();

    if (held) {
      body.state = 'held';
      return;
    }
    if (body.state === 'held') {
      body.state = 'down';
      T.down = 0; T.still = 0;
    }

    if (body.state === 'standing') {
      // Only feet on the ground can push: in the air nothing balances it.
      T.air = grounded ? 0 : T.air + h;
      let fall = !able || tilt > 0.75 || T.air > AIR_FALL;
      const ankles = [P.ankleL, P.ankleR].filter((p) => feet.includes(p));
      const support = ankles.length ? ankles.reduce((s, p) => s + p.x, 0) / ankles.length : (P.ankleL.x + P.ankleR.x) / 2;
      if (!fall && grounded) fall = Math.abs(captureOffset(support, h)) > CAPTURE;
      if (fall) {
        body.state = 'down';
        T.down = 0; T.still = 0;
        return;
      }
      if (!grounded) return;
      const surface = Math.max(...feet.map((p) => p.y + p.r));
      for (const name of ['pelvis', 'neck', 'head']) {
        pd(P[name], support + DX[name], surface - STAND[name], name === 'head' ? 0.5 : 1, BALANCE_MAX);
      }
      return;
    }

    if (body.state === 'down') {
      T.down += h;
      T.still = speed < 0.8 ? T.still + h : 0;
      if (able && T.down > 1.2 && T.still > 1.0) {
        body.state = 'rising';
        T.rise = 0;
        body.riseX = P.pelvis.x;
      }
      return;
    }

    // rising: lift the trunk over where the pelvis lay and bring the feet
    // under it; once the feet are planted under a raised trunk, finish the
    // stand over them, shifting the weight onto the feet.
    T.rise += h;
    if (!able || T.rise > 3.5) {
      body.state = 'down';
      T.down = 0; T.still = 0;
      return;
    }
    const surface = groundBelow(body.riseX, P.pelvis.y);
    const up = surface - P.pelvis.y;
    const planted = [P.ankleL, P.ankleR].filter((p) => feet.includes(p));
    const sx = planted.length && up > 0.6 * STAND.pelvis
      ? planted.reduce((sum, p) => sum + p.x, 0) / planted.length
      : body.riseX;
    const gain = Math.min(1, T.rise / 1.0);
    pd(P.pelvis, sx + DX.pelvis, surface - STAND.pelvis, gain, RISE_MAX);
    pd(P.neck, sx + DX.neck, surface - STAND.neck, gain, RISE_MAX);
    pd(P.head, sx + DX.head, surface - STAND.head, 0.5 * gain, RISE_MAX);
    pd(P.ankleL, sx + DX.ankleL, surface - ankleRest, 0.6 * gain, RISE_MAX);
    pd(P.ankleR, sx + DX.ankleR, surface - ankleRest, 0.6 * gain, RISE_MAX);
    if (T.rise > 0.6 && grounded && tilt < 0.25 && up > STAND.pelvis * 0.9) {
      body.state = 'standing';
      T.air = 0;
    }
  }

  world.controllers.push(control);
  return body;
}
