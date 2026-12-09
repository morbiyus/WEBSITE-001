// VAZEDGAME — Human Anatomy AZE: injuries and vital signs.
//
// Blows come from the physics world (landings, and objects that strike the
// body); shots are traced through each part's skin, muscle, bones and
// organs; the vital signs follow from what is hurt. Physiology runs much
// faster than in life, so its course shows within seconds. The model writes
// body.health, which the figure obeys: an unconscious body goes limp and a
// broken leg cannot carry it.

import { closestSegSeg } from './physics.js';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

// Blunt force, as an impact speed in m/s.
const BRUISE_FROM = 3.5;       // softer knocks leave nothing
const LOG_FROM = 6;            // harder ones are written to the log
const CONCUSSION_FROM = 5.5;   // to the head
const CONTUSION_FROM = 7;      // the organs inside a part start to suffer
const BRAIN_INJURY_FROM = 11;
const NECK_LOAD = 0.85;        // share of a blow to the head that the neck takes
const CORD_MARGIN = 2;         // a spine broken this far past its threshold hurts the cord

// A shot is a handgun round: its energy in joules is spent along the way.
const BULLET = { energy: 520, momentum: 2.9, push: 3, range: 40 };
const COST = { skin: 10, musclePerM: 650, bone: 180, skull: 160, ribs: 50, organ: 40 };
const EVENT_ORDER = { enter: 0, shell: 1, organ: 2, bone: 2, leave: 3 };

const BLAST = { radius: 2.5, power: 14 };

const ORGAN_ORDER = ['brain', 'heart', 'lungs', 'liver', 'stomach', 'kidneys', 'intestines'];

export function createAnatomy(body, { world, random = Math.random } = {}) {
  const particles = new Set(body.obj.particles);
  const organIndex = new Map();
  for (const part of body.parts) for (const def of part.organs) organIndex.set(def.id, { part, def });
  const states = new Map(body.parts.map((part) => [part.id, freshPart(part)]));
  let V = freshVitals();
  const log = [];
  const blows = []; // blunt blows since the lab last read them: where, how hard, which way
  let nextLogId = 1;
  let time = 0;

  function freshPart(part) {
    return {
      skin: 1,
      muscle: 1,
      bone: part.bone ? { broken: false, cord: false } : null,
      shell: part.shell ? { broken: false } : null,
      organs: Object.fromEntries(part.organs.map((o) => [o.id, 1])),
      marks: [],
    };
  }

  function freshVitals() {
    return {
      conscious: true, consciousness: 100, concussion: 0, shock: 0,
      oxygen: 98, pulse: 72, breathing: 14,
      heart: true, breathes: true, dead: false, hypoxia: false,
    };
  }

  const partOf = (p) => (typeof p === 'string' ? body.part(p) : p);
  const st = (part) => states.get(part.id);
  const organ = (id) => st(organIndex.get(id).part).organs[id];

  /** Adds a line to the log; the same line again within 2 s counts up instead. */
  function note(text, kind = 'injury') {
    const i = log.findIndex((e) => e.text === text && time - e.t < 2);
    if (i >= 0) {
      const [entry] = log.splice(i, 1);
      entry.count++;
      entry.t = time;
      log.push(entry);
      return;
    }
    log.push({ id: nextLogId++, t: time, text, kind, count: 1 });
    if (log.length > 60) log.shift();
  }

  // ---------- injuries ----------

  /** A world point in the part's own frame, so marks move with the part. */
  function local(part, x, y) {
    const f = body.frame(part);
    return {
      along: ((x - f.ox) * f.ax + (y - f.oy) * f.ay) / f.len,
      off: ((x - f.ox) * f.fx + (y - f.oy) * f.fy) / f.r,
    };
  }

  function mark(part, kind, x, y, severity, exit = false) {
    const s = st(part);
    const at = local(part, x, y);
    if (kind === 'bruise') {
      const f = body.frame(part);
      const same = s.marks.find((m) => m.kind === 'bruise'
        && Math.hypot((m.along - at.along) * f.len, (m.off - at.off) * f.r) < 0.06);
      if (same) {
        same.severity = Math.min(1, Math.max(same.severity, severity) + 0.15 * Math.min(same.severity, severity));
        return;
      }
    }
    s.marks.push({ kind, along: at.along, off: clamp(at.off, -1, 1), severity, exit, t: time });
    if (s.marks.length > 14) {
      const oldest = s.marks.findIndex((m) => m.kind === 'bruise');
      s.marks.splice(oldest >= 0 ? oldest : 0, 1);
    }
  }

  function hurtOrgan(part, def, amount) {
    if (!(amount > 0)) return;
    const organs = st(part).organs;
    const before = organs[def.id];
    const after = Math.max(0, before - amount);
    organs[def.id] = after;
    if (after < 0.3 && before >= 0.3) note(`${def.name} ağır zədələndi`);
    else if (after < 0.75 && before >= 0.75) note(`${def.name} zədələndi`);
    V.shock = Math.min(1, V.shock + amount * 0.3);
  }

  function breakBone(part, cord) {
    const bone = st(part).bone;
    if (!bone.broken) {
      bone.broken = true;
      note(`${part.bone.name} sındı`);
      V.shock = Math.min(1, V.shock + 0.15);
    }
    if (cord && part.bone.spinal && !bone.cord) {
      bone.cord = true;
      note(part.bone.spinal === 'neck'
        ? 'Onurğa beyni zədələndi: bütün bədən iflic oldu'
        : 'Onurğa beyni zədələndi: ayaqlar iflic oldu');
    }
  }

  function breakShell(part) {
    const shell = st(part).shell;
    if (shell.broken) return;
    shell.broken = true;
    note(`${part.shell.name} sındı`);
    V.shock = Math.min(1, V.shock + 0.1);
  }

  function concuss(amount) {
    if (!(amount > 0)) return;
    if (amount >= 15) note('Beyin silkələnməsi');
    V.concussion = Math.min(100, V.concussion + amount);
  }

  /**
   * A blow to a part at (x, y), as an impact speed in m/s. (dx, dy), if given,
   * is the way out of the blow: along a strike, away from a surface or a blast.
   */
  function blunt(part, v, x, y, dx = 0, dy = 0) {
    if (!(v >= BRUISE_FROM)) return;
    const s = st(part);
    const whole = !s.bone?.broken;
    const severity = Math.min(1, (v - BRUISE_FROM) / 8);
    mark(part, 'bruise', x, y, severity);
    s.skin = Math.max(0, s.skin - 0.2 * severity);
    s.muscle = Math.max(0, s.muscle - 0.12 * severity);
    if (v >= LOG_FROM) note(`${part.name}: güclü zərbə, ${v.toFixed(1)} m/s`, 'hit');
    if (part.bone && v >= part.bone.threshold) breakBone(part, v >= part.bone.threshold + CORD_MARGIN);
    if (part.shell && v >= part.shell.threshold) breakShell(part);
    const contusion = clamp((v - CONTUSION_FROM) / 12, 0, 1) * 0.7;
    for (const def of part.organs) if (def.id !== 'brain') hurtOrgan(part, def, contusion);
    if (part.id === 'head') {
      concuss((v - CONCUSSION_FROM) * 25);
      if (v >= BRAIN_INJURY_FROM) hurtOrgan(part, organIndex.get('brain').def, (v - BRAIN_INJURY_FROM + 1) * 0.12);
      const neck = body.part('neck');
      const load = v * NECK_LOAD;
      if (load >= neck.bone.threshold) breakBone(neck, load >= neck.bone.threshold + CORD_MARGIN);
    }
    blows.push({ part, v, x, y, dx, dy, broke: whole && Boolean(s.bone?.broken) });
    if (blows.length > 64) blows.shift();
  }

  /** Strikes a part (by id or object) at a speed in m/s; (x, y) defaults to its middle, (dx, dy) is the way of the blow. */
  function hit(partOrId, speed, x, y, dx = 0, dy = 0) {
    const part = partOf(partOrId);
    if (x === undefined) {
      const f = body.frame(part);
      const along = part.frameP ? 0 : f.len / 2;
      x = f.ox + f.ax * along;
      y = f.oy + f.ay * along;
    }
    blunt(part, speed, x, y, dx, dy);
  }

  // ---------- shots ----------

  /**
   * Fires a round from (ox, oy) along (dx, dy). The figure is seen from the
   * side, so a bullet travels in one plane: the near limbs, the trunk or
   * the far limbs, whichever it meets first. Returns what it went through:
   * { hits: [{ part, organs, bone, shell, entry, exit }], end, stopped, exited }.
   */
  function shoot(ox, oy, dx, dy, { range = BULLET.range } = {}) {
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    const at = (t) => ({ x: ox + dx * t, y: oy + dy * t });

    let block = range;
    let plane = null;
    const spans = [];
    for (const h of world.raycast(ox, oy, dx, dy, range)) {
      if (h.tIn >= block) break;
      if (h.kind !== 'capsule' || !body.ownsShape(h.shape)) { block = h.tIn; break; }
      const part = h.shape.data.part;
      const layer = part.side === 'L' ? 'near' : part.side === 'R' ? 'far' : 'mid';
      if (plane === null) plane = layer;
      if (layer === plane) spans.push({ part, t0: h.tIn, t1: h.tOut });
    }
    for (const s of spans) s.t1 = Math.min(s.t1, block);

    // Skin is crossed where the merged spans begin and end.
    const events = [];
    const intervals = [];
    for (const s of [...spans].sort((a, b) => a.t0 - b.t0)) {
      if (s.t1 <= s.t0) continue;
      const last = intervals.at(-1);
      if (last && s.t0 <= last.t1 + 1e-6) {
        if (s.t1 > last.t1) { last.t1 = s.t1; last.outPart = s.part; }
      } else {
        intervals.push({ t0: s.t0, t1: s.t1, inPart: s.part, outPart: s.part });
      }
    }
    for (const iv of intervals) {
      events.push({ t: iv.t0, kind: 'enter', part: iv.inPart });
      events.push({ t: iv.t1, kind: 'leave', part: iv.outPart });
    }
    for (const { part, t0, t1 } of spans) {
      if (t1 <= t0) continue;
      const a = at(t0);
      const b = at(t1);
      if (part.shell) {
        const cost = part.shell.id === 'skull' ? COST.skull : COST.ribs;
        const inset = Math.min(0.005, (t1 - t0) / 4);
        for (const t of [t0 + inset, t1 - inset]) {
          if (random() < part.shell.chance) events.push({ t, kind: 'shell', part, cost });
        }
      }
      if (part.bone) {
        const bone = body.boneSegment(part);
        const { s, t } = closestSegSeg(a.x, a.y, b.x, b.y, bone.x0, bone.y0, bone.x1, bone.y1);
        const gap = Math.hypot(
          a.x + (b.x - a.x) * s - (bone.x0 + (bone.x1 - bone.x0) * t),
          a.y + (b.y - a.y) * s - (bone.y0 + (bone.y1 - bone.y0) * t),
        );
        if (gap < bone.rad) events.push({ t: t0 + (t1 - t0) * s, kind: 'bone', part, cost: COST.bone });
      }
      for (const def of part.organs) {
        const o = body.organAt(part, def.id);
        const fx = o.x - ox;
        const fy = o.y - oy;
        const tc = fx * dx + fy * dy;
        const d2 = fx * fx + fy * fy - tc * tc;
        if (d2 >= o.r * o.r) continue;
        const half = Math.sqrt(o.r * o.r - d2);
        const tIn = Math.max(tc - half, t0);
        const tOut = Math.min(tc + half, t1);
        if (tIn >= tOut) continue;
        events.push({ t: tIn, kind: 'organ', part, def, chord: (tOut - tIn) / (2 * o.r), cost: COST.organ });
      }
    }
    events.sort((m, n) => m.t - n.t || EVENT_ORDER[m.kind] - EVENT_ORDER[n.kind]);

    // Walk the path, spending energy, until the bullet leaves or stops.
    let energy = BULLET.energy;
    let inside = 0;
    let tPrev = 0;
    let stopT = null;
    const records = new Map();
    const record = (part) => {
      if (!records.has(part)) records.set(part, { part, organs: [], bone: false, shell: false, entry: null, exit: null });
      return records.get(part);
    };
    for (const ev of events) {
      if (inside > 0) {
        const need = COST.musclePerM * (ev.t - tPrev);
        if (energy <= need) {
          stopT = tPrev + energy / COST.musclePerM;
          energy = 0;
          break;
        }
        energy -= need;
      }
      tPrev = ev.t;
      const rec = record(ev.part);
      const p = at(ev.t);
      if (ev.kind === 'enter') {
        inside++;
        energy -= COST.skin;
        rec.entry = p;
        mark(ev.part, 'hole', p.x, p.y, 1, false);
        st(ev.part).skin = Math.max(0, st(ev.part).skin - 0.1);
      } else if (ev.kind === 'leave') {
        inside--;
        energy -= COST.skin;
        if (energy > 0) {
          rec.exit = p;
          mark(ev.part, 'hole', p.x, p.y, 1, true);
          st(ev.part).skin = Math.max(0, st(ev.part).skin - 0.1);
        }
      } else if (ev.kind === 'shell') {
        breakShell(ev.part);
        rec.shell = true;
        energy -= ev.cost;
      } else if (ev.kind === 'bone') {
        breakBone(ev.part, Boolean(ev.part.bone.spinal));
        rec.bone = true;
        energy -= ev.cost;
      } else {
        // Any wound through the brain is fatal; other organs by how much is torn.
        hurtOrgan(ev.part, ev.def, ev.def.id === 'brain' ? 1 : 0.55 + 0.45 * Math.min(1, ev.chord));
        rec.organs.push(ev.def.id);
        energy -= ev.cost;
      }
      if (energy <= 0) {
        stopT = ev.t;
        break;
      }
    }

    const stopped = stopT !== null;
    const end = stopped ? at(stopT) : at(block);
    const hits = [...records.values()];
    const reach = stopped ? stopT : Infinity;
    let pathTotal = 0;
    const paths = new Map();
    for (const { part, t0, t1 } of spans) {
      const path = Math.max(0, Math.min(t1, reach) - t0);
      if (!records.has(part) || path <= 0) continue;
      paths.set(part, (paths.get(part) || 0) + path);
      pathTotal += path;
    }
    // Muscle torn along the way, and the push of the round.
    const deposited = (stopped ? BULLET.energy : BULLET.energy - Math.max(0, energy)) / BULLET.energy;
    for (const [part, path] of paths) {
      const s = st(part);
      s.muscle = Math.max(0, s.muscle - Math.min(1, path / (2 * part.r)) * 0.5);
      V.shock = Math.min(1, V.shock + 0.05);
      const impulse = (BULLET.momentum * BULLET.push * deposited * path) / pathTotal;
      const pts = part.pa === part.pb ? [part.pa] : [part.pa, part.pb];
      const mass = pts.reduce((m, q) => m + q.mass, 0);
      for (const q of pts) world.addVelocity(q, (dx * impulse) / mass, (dy * impulse) / mass);
    }
    const exited = hits.length > 0 && !stopped;
    if (hits.length) {
      const names = hits.map((r) => r.part.name);
      const organs = [...new Set(hits.flatMap((r) => r.organs))].map((id) => organIndex.get(id).def.name);
      note(`Güllə: ${names.join(', ')}${organs.length ? ` (${organs.join(', ')})` : ''} — ${exited ? 'keçib çıxdı' : 'bədəndə qaldı'}`, 'shot');
    }
    return { hits, end, stopped, exited, origin: { x: ox, y: oy } };
  }

  // ---------- blasts ----------

  /** An explosion at (x, y): pushes everything near and hurts the body. */
  function blast(x, y, { radius = BLAST.radius, power = BLAST.power } = {}) {
    const pushed = world.explode(x, y, radius, power);
    const strongest = new Map();
    for (const e of pushed) {
      if (!particles.has(e.particle)) continue;
      const part = body.partAtPoint(e.particle);
      if (!strongest.has(part) || strongest.get(part).strength < e.strength) strongest.set(part, e);
    }
    let worst = 0;
    for (const [part, e] of strongest) {
      const p = e.particle;
      worst = Math.max(worst, e.strength);
      blunt(part, e.strength * 0.7, p.x - e.nx * p.r, p.y - e.ny * p.r, e.nx, e.ny);
      if (part.id === 'chest') hurtOrgan(part, organIndex.get('lungs').def, clamp((e.strength - 4) / 12, 0, 1) * 0.8);
      if (part.id === 'head') concuss((e.strength - 3) * 8);
    }
    if (worst > 0) note(`Partlayış dalğası: ${worst.toFixed(1)} m/s`, 'hit');
    return pushed;
  }

  // ---------- the course of things ----------

  function paralysis() {
    let level = 'none';
    for (const part of body.parts) {
      const bone = st(part).bone;
      if (!bone || !bone.cord) continue;
      if (part.bone.spinal === 'neck') return 'full';
      level = 'legs';
    }
    return level;
  }

  function physiology(dt) {
    const lungs = organ('lungs');
    if (!V.dead && organ('brain') <= 0) {
      V.dead = true;
      V.heart = false;
      V.breathes = false;
      V.conscious = false;
      V.consciousness = 0;
      note('Həyat əlamətləri yoxdur', 'vital');
    }
    if (V.heart && organ('heart') < 0.3) {
      V.heart = false;
      note('Ürək dayandı', 'vital');
    }
    const canBreathe = !V.dead && paralysis() !== 'full' && organ('brain') > 0.15 && (V.heart || V.oxygen > 40);
    if (V.breathes && !canBreathe) {
      V.breathes = false;
      note('Tənəffüs dayandı', 'vital');
    } else if (!V.breathes && canBreathe && V.heart) {
      V.breathes = true;
    }

    // Oxygen reaching the brain; without it the brain is lost.
    if (V.heart && V.breathes) V.oxygen += clamp(40 + 58 * lungs - V.oxygen, -4 * dt, 12 * dt);
    else V.oxygen -= (V.heart ? 2.5 : 7) * dt;
    V.oxygen = clamp(V.oxygen, 0, 100);
    if (!V.dead && V.oxygen < 55) {
      if (!V.hypoxia) note('Beyinə oksigen çatmır', 'vital');
      V.hypoxia = true;
      const brain = st(organIndex.get('brain').part).organs;
      brain.brain = Math.max(0, brain.brain - ((55 - V.oxygen) / 55) * 0.06 * dt);
    } else if (V.oxygen > 70) {
      V.hypoxia = false;
    }

    V.concussion = Math.max(0, V.concussion - 6 * dt);
    V.shock = Math.max(0, V.shock - 0.01 * dt);
    const target = V.dead ? 0 : clamp(
      100 * Math.min(1, organ('brain') / 0.6) - V.concussion - Math.max(0, 75 - V.oxygen) * 3 - V.shock * 25,
      0, 100,
    );
    V.consciousness += clamp(target - V.consciousness, -150 * dt, 12 * dt);
    if (V.conscious && V.consciousness < 30) {
      V.conscious = false;
      if (!V.dead) note('Huşunu itirdi', 'vital');
    } else if (!V.conscious && !V.dead && V.consciousness > 45) {
      V.conscious = true;
      note('Özünə gəldi', 'vital');
    }

    const pulse = V.heart
      ? clamp(72 + V.shock * 60 + Math.max(0, 94 - V.oxygen) * 1.5 - (V.conscious ? 0 : 6), 35, 180)
      : 0;
    const breathing = V.breathes ? clamp(14 + V.shock * 14 + (1 - lungs) * 18, 6, 40) : 0;
    V.pulse = pulse === 0 || V.pulse === 0 ? pulse : V.pulse + clamp(pulse - V.pulse, -40 * dt, 40 * dt);
    V.breathing = breathing === 0 || V.breathing === 0 ? breathing : V.breathing + clamp(breathing - V.breathing, -10 * dt, 10 * dt);
  }

  /** What the figure can still do, for its controller. */
  function writeHealth() {
    const H = body.health;
    const para = paralysis();
    const broken = (id) => Boolean(states.get(id).bone?.broken);
    H.conscious = V.conscious && !V.dead;
    H.tone = H.conscious ? clamp(V.consciousness / 70, 0.55, 1) : 0;
    const R = H.regions;
    R.neck = para === 'full' ? 0 : broken('neck') ? 0.3 : 1;
    R.spine = para === 'full' ? 0 : broken('chest') || broken('abdomen') ? 0.35 : 1;
    for (const side of ['L', 'R']) {
      R[`arm${side}`] = para === 'full' ? 0 : broken(`upperArm${side}`) || broken(`forearm${side}`) ? 0.15 : 1;
      R[`leg${side}`] = para !== 'none' ? 0
        : broken(`thigh${side}`) || broken(`shin${side}`) || broken(`foot${side}`) ? 0.2 : 1;
    }
  }

  /** Reads this frame's blows from the world, then advances the vital signs. */
  function update(dt) {
    time += dt;
    const felt = new Map();
    const blow = (part, v, x, y, dx = 0, dy = 0) => {
      const b = felt.get(part);
      if (!b || b.v < v) felt.set(part, { v, x, y, dx, dy });
    };
    for (const p of particles) {
      if (p.impact >= BRUISE_FROM) blow(body.partAtPoint(p), p.impact, p.x - p.inx * p.r, p.y - p.iny * p.r, p.inx, p.iny);
    }
    for (const h of world.hits) {
      const mineA = body.ownsShape(h.a);
      if (mineA === body.ownsShape(h.b)) continue;
      const mine = mineA ? h.a : h.b;
      const other = mineA ? h.b : h.a;
      // Light things hit softly: a 10 kg object hits as hard as a wall.
      blow(mine.data.part, h.speed * clamp(Math.sqrt(massOf(other) / 10), 0.3, 1), h.x, h.y);
    }
    for (const [part, b] of felt) blunt(part, b.v, b.x, b.y, b.dx, b.dy);
    world.clearImpacts();
    physiology(dt);
    writeHealth();
  }

  // ---------- treatment ----------

  function revive(wasDown) {
    if (wasDown && organ('brain') > 0.5 && organ('heart') >= 0.3) {
      V.dead = false;
      V.heart = true;
      note('Reanimasiya uğurlu oldu', 'vital');
    }
  }

  function healPart(partOrId) {
    const part = partOf(partOrId);
    const wasDown = V.dead || !V.heart;
    states.set(part.id, freshPart(part));
    if (part.id === 'head') V.concussion = 0;
    V.shock *= 0.5;
    revive(wasDown);
    writeHealth();
  }

  function healAll() {
    const wasDown = V.dead || !V.heart;
    for (const part of body.parts) states.set(part.id, freshPart(part));
    V = freshVitals();
    note(wasDown ? 'Reanimasiya uğurlu oldu' : 'Tam müalicə olundu', wasDown ? 'vital' : 'info');
    writeHealth();
  }

  // ---------- readings ----------

  function fractures() {
    const out = [];
    for (const part of body.parts) {
      const s = st(part);
      if (s.bone?.broken) out.push(part.bone.name);
      if (s.shell?.broken) out.push(part.shell.name);
    }
    return out;
  }

  function status() {
    if (V.dead) return { text: 'Ölüm', level: 4 };
    if (!V.heart || !V.breathes || V.oxygen < 60) return { text: 'Kritik', level: 3 };
    const broken = fractures().length;
    const vitalLow = ['brain', 'heart', 'lungs'].some((id) => organ(id) < 0.5);
    if (!V.conscious || paralysis() !== 'none' || vitalLow || broken >= 2) return { text: 'Ağır', level: 2 };
    const hurt = broken > 0 || V.concussion > 10
      || ORGAN_ORDER.some((id) => organ(id) < 1)
      || body.parts.some((p) => st(p).skin < 0.95 || st(p).muscle < 0.95);
    return hurt ? { text: 'Yüngül', level: 1 } : { text: 'Sağlam', level: 0 };
  }

  function vitals() {
    const dead = V.dead;
    const conscious = V.conscious && !dead;
    return {
      dead,
      conscious,
      consciousness: Math.round(V.consciousness),
      mind: dead ? 'Yoxdur' : !conscious ? 'Huşsuz' : V.consciousness < 70 ? 'Sərsəm' : 'Aydın',
      pulse: Math.round(V.pulse),
      breathing: Math.round(V.breathing),
      oxygen: Math.round(V.oxygen),
      heartBeating: V.heart,
      breathingOn: V.breathes,
      paralysis: paralysis(),
      status: status(),
    };
  }

  function organs() {
    return ORGAN_ORDER.map((id) => {
      const { part, def } = organIndex.get(id);
      return { id, name: def.name, health: organ(id), vital: Boolean(def.vital), part: part.id };
    });
  }

  return {
    log,
    update,
    hit,
    shoot,
    blast,
    healPart,
    healAll,
    vitals,
    organs,
    fractures,
    partState: (id) => states.get(id),
    /** The blunt blows since this was last called, for the lab to draw blood from. */
    takeBlows: () => blows.splice(0),
    pulse: () => V.pulse,
    now: () => time,
  };
}

function massOf(shape) {
  if (shape.kind === 'poly') return shape.particles.reduce((m, p) => m + p.mass, 0);
  return shape.a === shape.b ? shape.a.mass : shape.a.mass + shape.b.mass;
}
