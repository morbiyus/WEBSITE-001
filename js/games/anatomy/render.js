// VAZEDGAME — Human Anatomy AZE: drawing the lab on a canvas.
//
// Everything is drawn in metres on a canvas scaled to device pixels. The
// figure is an ivory mannequin outlined in gold, its far limbs a shade
// darker. The anatomy view turns the skin to glass and shows the bones and
// the organs, coloured by their health. Blood, unless it is switched off:
// wounds are red and run down the skin, drops fly and stain the room, and
// stains dry darker. With it off, a wound is a dark mark with a gold rim.
// A bruise is a violet shade.

import { LAYERS, markPoint } from './lab.js';
import { FLOOR } from './scenes.js';

const C = {
  black: '#000000', onyx: '#0D0B09', onyx2: '#16130F', line: '#2B251D', line2: '#43392C',
  gold: '#D4AF37', goldHi: '#F5E4A0', goldLo: '#8A6A22',
  ivory: '#F3EBDC', ivoryFar: '#B5AA97', mist: '#A0968A', red: '#FF6B5E', green: '#5FD08A',
};
const FONT = 'Archivo, system-ui, sans-serif';
const TAU = Math.PI * 2;
// Blood: fresh, then dried; the dark of a wound.
const BLOOD_FRESH = [172, 18, 30];
const BLOOD_DRY = [100, 12, 18];
const BLOOD_SHINE = [236, 92, 92];
const WOUND = '#2A0406';
const DRY_TIME = 40; // s for a stain to dry dark
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
// Crash-test rings on the knees and elbows.
const RINGS = { thighL: 'kneeL', thighR: 'kneeR', upperArmL: 'elbowL', upperArmR: 'elbowR' };

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

/** Gold while healthy, red as it fails, dark once lost. */
function organColour(health, alpha) {
  const gold = [212, 175, 55];
  const red = [255, 107, 94];
  const lost = [70, 28, 24];
  const c = health >= 0.3 ? mix(gold, red, (1 - health) / 0.7) : mix(red, lost, (0.3 - health) / 0.3);
  return `rgba(${c[0]},${c[1]},${c[2]},${alpha})`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let dpr = 1;
  let s = 1;   // device pixels per metre
  let u = 1;   // one CSS pixel, in metres
  let backdrop = null;
  let backdropKey = '';
  const spins = new WeakMap();

  function resize(cssWidth, cssHeight, ratio, world) {
    dpr = ratio;
    canvas.width = Math.max(1, Math.round(cssWidth * ratio));
    canvas.height = Math.max(1, Math.round(cssHeight * ratio));
    s = canvas.width / world.width;
    u = dpr / s;
  }

  /** The scale the canvas is shown at, in CSS pixels per metre. */
  const scale = () => s / dpr;

  function draw({ lab, scan, effects, ui, badges = [], hud = [], level = 0 }) {
    const { world, body, anatomy } = lab;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    drawBackdrop(world);
    ctx.setTransform(s, 0, 0, s, 0, 0);
    ctx.lineJoin = 'round';
    const gore = lab.blood.enabled;
    drawRects(world);
    if (gore) drawStains(world, lab.blood, false);
    drawObjects(world, body);
    drawFigure(body, anatomy, scan, ui.hover?.part || null, gore);
    if (gore) {
      drawStains(world, lab.blood, true); // pools spread out in front of what lies in them
      drawDrops(lab.blood);
    }
    drawEffects(effects);
    drawUi(world, ui);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const hudRight = drawHud(hud, level);
    drawBadges(badges, hudRight);
    if (ui.hover?.label) drawLabel(ui.hover.label, ui.hover.x * s, ui.hover.y * s);
  }

  // ---------- the room ----------

  function drawBackdrop(world) {
    const key = `${canvas.width}x${canvas.height}/${world.width}x${world.height}`;
    if (!backdrop || backdropKey !== key) {
      backdropKey = key;
      backdrop = document.createElement('canvas');
      backdrop.width = canvas.width;
      backdrop.height = canvas.height;
      paintBackdrop(backdrop.getContext('2d'), world);
    }
    ctx.drawImage(backdrop, 0, 0);
  }

  function paintBackdrop(g, world) {
    const W = world.width;
    const H = world.height;
    g.fillStyle = C.black;
    g.fillRect(0, 0, backdrop.width, backdrop.height);
    g.setTransform(s, 0, 0, s, 0, 0);
    const glow = g.createRadialGradient(W * 0.5, H * 0.2, 0, W * 0.5, H * 0.2, Math.max(W, H) * 0.85);
    glow.addColorStop(0, 'rgba(212,175,55,0.10)');
    glow.addColorStop(0.55, 'rgba(212,175,55,0.03)');
    glow.addColorStop(1, 'rgba(212,175,55,0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, W, H);
    // A half-metre grid, every metre a little brighter.
    const floorY = H - FLOOR;
    g.lineWidth = u;
    for (let i = 0; i * 0.5 <= W; i++) {
      g.strokeStyle = i % 2 ? 'rgba(212,175,55,0.035)' : 'rgba(212,175,55,0.07)';
      g.beginPath(); g.moveTo(i * 0.5, 0); g.lineTo(i * 0.5, floorY); g.stroke();
    }
    for (let i = 0; floorY - i * 0.5 >= 0; i++) {
      const y = floorY - i * 0.5;
      g.strokeStyle = i % 2 ? 'rgba(212,175,55,0.035)' : 'rgba(212,175,55,0.07)';
      g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke();
    }
    // A height ruler on the left, from the floor up.
    g.strokeStyle = 'rgba(212,175,55,0.55)';
    g.lineWidth = u;
    g.beginPath(); g.moveTo(0.04, floorY); g.lineTo(0.04, 0.1); g.stroke();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.font = `500 ${10 * dpr}px ${FONT}`;
    g.fillStyle = 'rgba(160,150,138,0.9)';
    g.textBaseline = 'middle';
    for (let i = 1; floorY - i * 0.5 > 0.2; i++) {
      const y = (floorY - i * 0.5) * s;
      if (y < 40 * dpr) break; // the readings sit up there
      const major = i % 2 === 0;
      g.strokeStyle = major ? 'rgba(212,175,55,0.7)' : 'rgba(212,175,55,0.4)';
      g.lineWidth = dpr;
      g.beginPath(); g.moveTo(0.04 * s, y); g.lineTo(0.04 * s + (major ? 10 : 5) * dpr, y); g.stroke();
      if (major) g.fillText(`${i / 2} m`, 0.04 * s + 13 * dpr, y);
    }
  }

  function drawRects(world) {
    for (const r of world.rects) {
      const look = r.data.look;
      if (look === 'floor') {
        const g = ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
        g.addColorStop(0, C.onyx2);
        g.addColorStop(1, C.black);
        ctx.fillStyle = g;
        ctx.fillRect(r.x, r.y, r.w, r.h);
      } else if (r.data.user) {
        ctx.fillStyle = '#1E1912';
        ctx.fillRect(r.x, r.y, r.w, r.h);
        ctx.strokeStyle = C.goldLo;
        ctx.lineWidth = u;
        ctx.strokeRect(r.x + u / 2, r.y + u / 2, r.w - u, r.h - u);
      } else {
        const g = ctx.createLinearGradient(0, r.y, 0, r.y + Math.min(r.h, 2));
        g.addColorStop(0, '#1A1611');
        g.addColorStop(1, C.onyx);
        ctx.fillStyle = g;
        ctx.fillRect(r.x, r.y, r.w, r.h);
        ctx.strokeStyle = C.line2;
        ctx.lineWidth = u;
        ctx.strokeRect(r.x + u / 2, r.y + u / 2, r.w - u, r.h - u);
        if (look === 'tower') {
          ctx.strokeStyle = 'rgba(67,57,44,0.7)';
          ctx.beginPath();
          for (let y = r.y + 0.5; y < r.y + r.h; y += 0.5) { ctx.moveTo(r.x, y); ctx.lineTo(r.x + r.w, y); }
          ctx.stroke();
        }
      }
      // The surface you stand on is gold.
      ctx.strokeStyle = r.data.user ? C.goldHi : C.gold;
      ctx.lineWidth = 1.5 * u;
      ctx.beginPath();
      ctx.moveTo(r.x, r.y + 0.75 * u);
      ctx.lineTo(r.x + r.w, r.y + 0.75 * u);
      ctx.stroke();
    }
  }

  // ---------- blood ----------

  /**
   * Blood on the surfaces, seen edge on: a pool on a floor (`pools`), or else
   * a splash and a run on a wall and a smear under a ledge.
   */
  function drawStains(world, blood, pools) {
    if (!blood.stains.length) return;
    const live = new Set(world.rects);
    ctx.save();
    ctx.lineCap = 'round';
    for (const st of blood.stains) {
      if ((st.side === 'top') !== pools) continue;
      if (st.rect && !live.has(st.rect)) continue; // its platform is gone (the lab may be paused)
      const dry = clamp((blood.time - st.born) / DRY_TIME, 0, 1);
      const colour = rgba(mix(BLOOD_FRESH, BLOOD_DRY, dry), 0.95);
      const thick = Math.max(2.4 * u, Math.min(0.05, st.r * 0.28));
      ctx.fillStyle = colour;
      ctx.beginPath();
      if (st.side === 'top') ctx.ellipse(st.x, st.y, st.r, thick, 0, Math.PI, TAU);
      else if (st.side === 'bottom') ctx.ellipse(st.x, st.y, st.r, thick, 0, 0, Math.PI);
      else if (st.side === 'left') ctx.ellipse(st.x, st.y, thick, st.r, 0, Math.PI / 2, Math.PI * 1.5);
      else ctx.ellipse(st.x, st.y, thick, st.r, 0, -Math.PI / 2, Math.PI / 2);
      ctx.fill();
      if (st.side === 'top' && st.r > 0.05 && dry < 1) {
        // A wet shine along the top of a fresh pool.
        ctx.strokeStyle = rgba(BLOOD_SHINE, 0.55 * (1 - dry));
        ctx.lineWidth = u;
        ctx.beginPath();
        ctx.ellipse(st.x, st.y, st.r * 0.82, thick * 0.72, 0, Math.PI * 1.18, Math.PI * 1.7);
        ctx.stroke();
      }
      if (st.side === 'left' || st.side === 'right') {
        const x = st.x + (st.side === 'left' ? -0.35 : 0.35) * thick;
        const end = Math.min(st.rect ? st.rect.y + st.rect.h : Infinity, st.y + st.r * 1.8);
        ctx.strokeStyle = colour;
        ctx.lineWidth = Math.max(1.2 * u, thick * 0.7);
        ctx.beginPath(); ctx.moveTo(x, st.y); ctx.lineTo(x, end); ctx.stroke();
      }
    }
    ctx.restore();
  }

  /** Drops in the air, each a short streak along its path. */
  function drawDrops(blood) {
    if (!blood.drops.length) return;
    ctx.save();
    ctx.strokeStyle = rgba(BLOOD_FRESH, 1);
    ctx.lineCap = 'round';
    for (const d of blood.drops) {
      ctx.lineWidth = Math.max(2 * d.r, 1.8 * u);
      ctx.beginPath();
      ctx.moveTo(d.x - d.vx * 0.014, d.y - d.vy * 0.014);
      ctx.lineTo(d.x, d.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ---------- things ----------

  function drawObjects(world, body) {
    for (const obj of world.objects) {
      if (obj === body.obj) continue;
      if (obj.type === 'ball') drawBall(obj);
      else if (obj.type === 'box') drawBox(obj);
    }
  }

  function drawBall(obj) {
    const p = obj.particles[0];
    const r = obj.radius;
    const last = spins.get(obj) || { x: p.x, a: 0 };
    last.a += (p.x - last.x) / r;
    last.x = p.x;
    spins.set(obj, last);
    const heavy = obj.data.kind === 'kure';
    const g = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.4, r * 0.1, p.x, p.y, r);
    if (heavy) {
      g.addColorStop(0, '#6A5F51');
      g.addColorStop(1, '#100D0A');
    } else {
      g.addColorStop(0, '#FFFBF2');
      g.addColorStop(1, '#C9BCA5');
    }
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.fill();
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(last.a);
    ctx.strokeStyle = heavy ? 'rgba(212,175,55,0.45)' : C.goldLo;
    ctx.lineWidth = 1.2 * u;
    ctx.beginPath();
    ctx.moveTo(-r, 0); ctx.quadraticCurveTo(0, -r * 0.55, r, 0);
    ctx.moveTo(-r, 0); ctx.quadraticCurveTo(0, r * 0.55, r, 0);
    if (!heavy) { ctx.moveTo(0, -r); ctx.lineTo(0, r); }
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = C.gold;
    ctx.lineWidth = 1.4 * u;
    ctx.beginPath(); ctx.arc(p.x, p.y, r - 0.7 * u, 0, TAU); ctx.stroke();
  }

  function drawBox(obj) {
    const q = obj.particles;
    ctx.beginPath();
    ctx.moveTo(q[0].x, q[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(q[i].x, q[i].y);
    ctx.closePath();
    ctx.fillStyle = '#1C170F';
    ctx.fill();
    ctx.strokeStyle = C.goldLo;
    ctx.lineWidth = 2 * obj.radius;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(212,175,55,0.4)';
    ctx.lineWidth = 1.5 * u;
    ctx.beginPath();
    ctx.moveTo(q[0].x, q[0].y); ctx.lineTo(q[2].x, q[2].y);
    ctx.moveTo(q[1].x, q[1].y); ctx.lineTo(q[3].x, q[3].y);
    ctx.stroke();
  }

  // ---------- the figure ----------

  function capsulePath(part, r) {
    const a = part.pa;
    const b = part.pb;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    if (dx * dx + dy * dy < 1e-10) {
      ctx.moveTo(a.x + r, a.y);
      ctx.arc(a.x, a.y, r, 0, TAU);
      return;
    }
    const ang = Math.atan2(dy, dx);
    ctx.moveTo(b.x + Math.cos(ang - Math.PI / 2) * r, b.y + Math.sin(ang - Math.PI / 2) * r);
    ctx.arc(b.x, b.y, r, ang - Math.PI / 2, ang + Math.PI / 2);
    ctx.arc(a.x, a.y, r, ang + Math.PI / 2, ang + Math.PI * 1.5);
    ctx.closePath();
  }

  function drawFigure(body, anatomy, scan, highlight, gore) {
    for (const layer of LAYERS) {
      const parts = layer.parts.map((id) => body.part(id));
      if (scan) {
        ctx.beginPath();
        for (const part of parts) capsulePath(part, part.r);
        ctx.fillStyle = layer.far ? 'rgba(181,170,151,0.08)' : 'rgba(243,235,220,0.12)';
        ctx.fill();
        ctx.strokeStyle = layer.far ? 'rgba(138,106,34,0.5)' : 'rgba(212,175,55,0.65)';
        ctx.lineWidth = u;
        ctx.stroke();
        for (const part of parts) drawInside(body, anatomy, part, layer.far);
      } else {
        ctx.beginPath();
        for (const part of parts) capsulePath(part, part.r + 1.6 * u);
        ctx.fillStyle = layer.far ? C.goldLo : C.gold;
        ctx.fill();
        ctx.beginPath();
        for (const part of parts) capsulePath(part, part.r);
        ctx.fillStyle = layer.far ? C.ivoryFar : C.ivory;
        ctx.fill();
        for (const part of parts) {
          const ring = RINGS[part.id];
          if (!ring) continue;
          const p = body.points[ring];
          ctx.strokeStyle = layer.far ? 'rgba(138,106,34,0.8)' : C.goldLo;
          ctx.lineWidth = 1.2 * u;
          ctx.beginPath(); ctx.arc(p.x, p.y, Math.min(0.022, part.r * 0.5), 0, TAU); ctx.stroke();
        }
      }
      for (const part of parts) drawMarks(body, anatomy, part, scan, gore);
      if (!scan && layer.parts.includes('head')) drawFace(body, anatomy);
    }
    if (highlight) {
      ctx.beginPath();
      capsulePath(highlight, highlight.r + 2 * u);
      ctx.strokeStyle = C.goldHi;
      ctx.lineWidth = 1.5 * u;
      ctx.stroke();
    }
  }

  /** A point in a part's frame: along its axis, and out to its front. */
  function at(f, along, off) {
    return { x: f.ox + f.ax * along * f.len + f.fx * off * f.r, y: f.oy + f.ay * along * f.len + f.fy * off * f.r };
  }

  function drawMarks(body, anatomy, part, scan, gore) {
    const marks = anatomy.partState(part.id).marks;
    if (!marks.length) return;
    const f = body.frame(part);
    const now = anatomy.now();
    ctx.save();
    ctx.beginPath();
    capsulePath(part, part.r);
    ctx.clip();
    for (const m of marks) {
      const p = markPoint(f, m);
      if (m.kind === 'bruise') {
        if (scan) continue;
        const r = 0.025 + 0.04 * m.severity;
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
        g.addColorStop(0, `rgba(92,52,124,${0.2 + 0.5 * m.severity})`);
        g.addColorStop(1, 'rgba(92,52,124,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.fill();
      } else if (gore) {
        const r = m.exit ? 0.016 : 0.012;
        if (!scan) {
          // Blood around the hole, and a run down the skin that lengthens for a few seconds.
          const run = Math.min(0.09, 0.012 + (now - m.t) * 0.035);
          const trickle = ctx.createLinearGradient(p.x, p.y, p.x, p.y + run);
          trickle.addColorStop(0, rgba(BLOOD_FRESH, 0.95));
          trickle.addColorStop(1, rgba(BLOOD_FRESH, 0));
          ctx.strokeStyle = trickle;
          ctx.lineWidth = r * 1.1;
          ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y + run); ctx.stroke();
          const halo = ctx.createRadialGradient(p.x, p.y, r * 0.5, p.x, p.y, r * 2.4);
          halo.addColorStop(0, rgba(BLOOD_FRESH, 0.75));
          halo.addColorStop(1, rgba(BLOOD_FRESH, 0));
          ctx.fillStyle = halo;
          ctx.beginPath(); ctx.arc(p.x, p.y, r * 2.4, 0, TAU); ctx.fill();
        }
        ctx.fillStyle = WOUND;
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.fill();
        ctx.strokeStyle = rgba(BLOOD_FRESH, 1);
        ctx.lineWidth = 1.2 * u;
        ctx.stroke();
      } else {
        const r = m.exit ? 0.016 : 0.012;
        ctx.fillStyle = C.onyx;
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.fill();
        ctx.strokeStyle = C.gold;
        ctx.lineWidth = 1.2 * u;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawFace(body, anatomy) {
    const head = body.part('head');
    const f = body.frame(head);
    const eye = at(f, -0.18, 0.5);
    const v = anatomy.vitals();
    ctx.strokeStyle = C.onyx;
    ctx.fillStyle = C.onyx;
    ctx.lineWidth = 1.6 * u;
    ctx.lineCap = 'round';
    if (v.dead) {
      const d = 0.014;
      ctx.beginPath();
      ctx.moveTo(eye.x - d, eye.y - d); ctx.lineTo(eye.x + d, eye.y + d);
      ctx.moveTo(eye.x - d, eye.y + d); ctx.lineTo(eye.x + d, eye.y - d);
      ctx.stroke();
    } else if (!v.conscious) {
      const d = 0.016;
      ctx.beginPath();
      ctx.moveTo(eye.x - f.fx * d, eye.y - f.fy * d); ctx.lineTo(eye.x + f.fx * d, eye.y + f.fy * d);
      ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(eye.x, eye.y, Math.max(0.011, 1.6 * u), 0, TAU); ctx.fill();
    }
    // A gold band across the brow, like a test dummy's.
    const a = at(f, -0.55, -0.92);
    const b = at(f, -0.55, 0.92);
    ctx.strokeStyle = 'rgba(138,106,34,0.7)';
    ctx.lineWidth = 1.2 * u;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.lineCap = 'butt';
  }

  function drawInside(body, anatomy, part, far) {
    const st = anatomy.partState(part.id);
    const f = body.frame(part);
    const alpha = far ? 0.55 : 0.9;
    for (const def of part.organs) {
      const o = body.organAt(part, def.id);
      ctx.fillStyle = organColour(st.organs[def.id], far ? 0.45 : 0.85);
      ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, TAU); ctx.fill();
      ctx.strokeStyle = `rgba(245,228,160,${far ? 0.3 : 0.6})`;
      ctx.lineWidth = u;
      ctx.stroke();
    }
    if (part.bone) drawBone(body.boneSegment(part), part.bone, st.bone, alpha);
    if (part.shell) {
      if (part.id === 'head') drawSkull(f, part.r, st.shell.broken);
      else drawRibs(f, st.shell.broken, alpha);
    }
  }

  function drawBone(b, def, state, alpha) {
    const w = Math.max(2 * b.rad, 2.5 * u);
    const col = `rgba(243,235,220,${alpha})`;
    ctx.lineCap = 'round';
    if (def.spinal) {
      ctx.strokeStyle = col;
      ctx.lineCap = 'butt';
      ctx.setLineDash([w * 0.9, w * 0.45]);
      ctx.lineWidth = w * 1.3;
      segment(b.x0, b.y0, b.x1, b.y1);
      ctx.setLineDash([]);
      ctx.strokeStyle = state.cord ? C.red : C.gold;
      ctx.lineWidth = Math.max(u, w * 0.3);
      segment(b.x0, b.y0, b.x1, b.y1);
      if (state.broken) crack((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, b.x1 - b.x0, b.y1 - b.y0, w * 2.2);
      ctx.lineCap = 'butt';
      return;
    }
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = w;
    const mx = (b.x0 + b.x1) / 2;
    const my = (b.y0 + b.y1) / 2;
    if (state.broken) {
      const gap = 0.04;
      segment(b.x0, b.y0, mx + (b.x0 - mx) * gap * 2, my + (b.y0 - my) * gap * 2);
      segment(mx + (b.x1 - mx) * gap * 2, my + (b.y1 - my) * gap * 2, b.x1, b.y1);
      crack(mx, my, b.x1 - b.x0, b.y1 - b.y0, w * 2.4);
    } else {
      segment(b.x0, b.y0, b.x1, b.y1);
    }
    for (const [x, y] of [[b.x0, b.y0], [b.x1, b.y1]]) {
      ctx.beginPath(); ctx.arc(x, y, w * 0.8, 0, TAU); ctx.fill();
    }
    ctx.lineCap = 'butt';
  }

  function segment(x0, y0, x1, y1) {
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  }

  /** A red zigzag across a bone at (x, y); (dx, dy) is the bone's direction. */
  function crack(x, y, dx, dy, size) {
    const l = Math.hypot(dx, dy) || 1;
    const nx = -dy / l;
    const ny = dx / l;
    const tx = dx / l;
    const ty = dy / l;
    ctx.strokeStyle = C.red;
    ctx.lineWidth = 1.6 * u;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - nx * size + tx * size * 0.2, y - ny * size + ty * size * 0.2);
    ctx.lineTo(x - nx * size * 0.3 - tx * size * 0.2, y - ny * size * 0.3 - ty * size * 0.2);
    ctx.lineTo(x + nx * size * 0.3 + tx * size * 0.2, y + ny * size * 0.3 + ty * size * 0.2);
    ctx.lineTo(x + nx * size - tx * size * 0.2, y + ny * size - ty * size * 0.2);
    ctx.stroke();
  }

  function drawSkull(f, r, broken) {
    ctx.strokeStyle = 'rgba(243,235,220,0.9)';
    ctx.lineWidth = Math.max(0.014, 2 * u);
    ctx.beginPath(); ctx.arc(f.ox, f.oy, r * 0.84, 0, TAU); ctx.stroke();
    if (broken) {
      const top = at(f, -0.84, 0.15);
      crack(top.x, top.y, f.fx, f.fy, r * 0.35);
    }
  }

  function drawRibs(f, broken, alpha) {
    ctx.lineWidth = Math.max(0.01, 1.8 * u);
    for (let k = 0; k < 6; k++) {
      const a = 0.16 + k * 0.13;
      const p0 = at(f, a, -0.66);
      const c = at(f, a - 0.08, 0.2);
      const p1 = at(f, a + 0.1, 0.8);
      const cracked = broken && (k === 2 || k === 3);
      ctx.strokeStyle = cracked ? C.red : `rgba(243,235,220,${alpha * 0.85})`;
      ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.quadraticCurveTo(c.x, c.y, p1.x, p1.y); ctx.stroke();
    }
  }

  // ---------- effects and tools ----------

  function drawEffects(effects) {
    for (const e of effects) {
      const k = clamp(e.age / e.life, 0, 1);
      const a = 1 - k;
      if (e.type === 'shot') {
        ctx.strokeStyle = `rgba(245,228,160,${a * 0.9})`;
        ctx.lineWidth = 2 * u;
        segment(e.x0, e.y0, e.x1, e.y1);
        ctx.fillStyle = `rgba(245,228,160,${a})`;
        ctx.beginPath(); ctx.arc(e.x0, e.y0, 0.03 + 0.05 * a, 0, TAU); ctx.fill();
        for (const p of e.points) {
          ctx.strokeStyle = `rgba(212,175,55,${a})`;
          ctx.lineWidth = 1.2 * u;
          ctx.beginPath(); ctx.arc(p.x, p.y, 0.02 + 0.06 * k, 0, TAU); ctx.stroke();
        }
      } else if (e.type === 'blast') {
        const r = e.r * (0.15 + 0.85 * (1 - (1 - k) * (1 - k)));
        const g = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, r);
        g.addColorStop(0, `rgba(245,228,160,${0.45 * a})`);
        g.addColorStop(0.6, `rgba(212,175,55,${0.15 * a})`);
        g.addColorStop(1, 'rgba(212,175,55,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(e.x, e.y, r, 0, TAU); ctx.fill();
        ctx.strokeStyle = `rgba(212,175,55,${a})`;
        ctx.lineWidth = (1.5 + 4 * a) * u;
        ctx.beginPath(); ctx.arc(e.x, e.y, r, 0, TAU); ctx.stroke();
      } else if (e.type === 'hit') {
        ctx.strokeStyle = `rgba(245,228,160,${a})`;
        ctx.lineWidth = 1.6 * u;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * TAU;
          const r0 = 0.03 + 0.05 * k;
          const r1 = r0 + 0.05 + 0.04 * a;
          ctx.moveTo(e.x + Math.cos(ang) * r0, e.y + Math.sin(ang) * r0);
          ctx.lineTo(e.x + Math.cos(ang) * r1, e.y + Math.sin(ang) * r1);
        }
        ctx.stroke();
      } else if (e.type === 'heal') {
        ctx.strokeStyle = `rgba(95,208,138,${a})`;
        ctx.lineWidth = 2 * u;
        ctx.beginPath(); ctx.arc(e.x, e.y, 0.06 + 0.22 * k, 0, TAU); ctx.stroke();
        const d = 0.04;
        ctx.beginPath();
        ctx.moveTo(e.x - d, e.y); ctx.lineTo(e.x + d, e.y);
        ctx.moveTo(e.x, e.y - d); ctx.lineTo(e.x, e.y + d);
        ctx.stroke();
      } else if (e.type === 'erase' || e.type === 'deny') {
        ctx.strokeStyle = `rgba(255,107,94,${a})`;
        ctx.lineWidth = 2 * u;
        const d = 0.06 + (e.type === 'erase' ? 0.08 * k : 0);
        ctx.beginPath();
        ctx.moveTo(e.x - d, e.y - d); ctx.lineTo(e.x + d, e.y + d);
        ctx.moveTo(e.x - d, e.y + d); ctx.lineTo(e.x + d, e.y - d);
        ctx.stroke();
      }
    }
  }

  function arrow(x0, y0, x1, y1, colour) {
    const l = Math.hypot(x1 - x0, y1 - y0);
    if (l < 1e-6) return;
    const tx = (x1 - x0) / l;
    const ty = (y1 - y0) / l;
    const head = Math.min(0.12, l * 0.4);
    ctx.strokeStyle = colour;
    ctx.lineWidth = 2 * u;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
    ctx.moveTo(x1, y1); ctx.lineTo(x1 - tx * head - ty * head * 0.6, y1 - ty * head + tx * head * 0.6);
    ctx.moveTo(x1, y1); ctx.lineTo(x1 - tx * head + ty * head * 0.6, y1 - ty * head - tx * head * 0.6);
    ctx.stroke();
    ctx.lineCap = 'butt';
  }

  function drawUi(world, ui) {
    const G = world.grabbed;
    if (G) {
      const x = G.a.x + (G.b.x - G.a.x) * G.s;
      const y = G.a.y + (G.b.y - G.a.y) * G.s;
      ctx.strokeStyle = 'rgba(245,228,160,0.8)';
      ctx.lineWidth = 1.2 * u;
      segment(x, y, G.tx, G.ty);
      ctx.beginPath(); ctx.arc(G.tx, G.ty, 0.04, 0, TAU); ctx.stroke();
    }
    if (ui.aim) {
      const { x0, y0, x1, y1 } = ui.aim;
      ctx.setLineDash([6 * u, 4 * u]);
      ctx.strokeStyle = 'rgba(255,107,94,0.9)';
      ctx.lineWidth = 1.4 * u;
      segment(x0, y0, x1, y1);
      ctx.setLineDash([]);
      ctx.fillStyle = C.red;
      ctx.beginPath(); ctx.arc(x1, y1, 3 * u, 0, TAU); ctx.fill();
      ctx.strokeStyle = C.goldHi;
      ctx.lineWidth = 1.4 * u;
      ctx.beginPath(); ctx.arc(x0, y0, 0.07, 0, TAU); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x0 - 0.11, y0); ctx.lineTo(x0 - 0.03, y0);
      ctx.moveTo(x0 + 0.03, y0); ctx.lineTo(x0 + 0.11, y0);
      ctx.moveTo(x0, y0 - 0.11); ctx.lineTo(x0, y0 - 0.03);
      ctx.moveTo(x0, y0 + 0.03); ctx.lineTo(x0, y0 + 0.11);
      ctx.stroke();
    }
    if (ui.swipe) arrow(ui.swipe.x0, ui.swipe.y0, ui.swipe.x1, ui.swipe.y1, C.goldHi);
    if (ui.throw) {
      const t = ui.throw;
      ctx.setLineDash([4 * u, 3 * u]);
      ctx.strokeStyle = 'rgba(245,228,160,0.8)';
      ctx.lineWidth = 1.4 * u;
      ctx.beginPath();
      if (t.box) ctx.rect(t.x0 - t.w / 2, t.y0 - t.h / 2, t.w, t.h);
      else ctx.arc(t.x0, t.y0, t.r, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      if (t.x1 !== undefined) arrow(t.x0, t.y0, t.x1, t.y1, C.gold);
    }
    if (ui.platform) {
      const p = ui.platform;
      ctx.fillStyle = p.ok ? 'rgba(212,175,55,0.12)' : 'rgba(255,107,94,0.12)';
      ctx.fillRect(p.x, p.y, p.w, p.h);
      ctx.setLineDash([5 * u, 4 * u]);
      ctx.strokeStyle = p.ok ? C.goldHi : C.red;
      ctx.lineWidth = 1.4 * u;
      ctx.strokeRect(p.x, p.y, p.w, p.h);
      ctx.setLineDash([]);
    }
    if (ui.hover?.obj) {
      const o = ui.hover.obj;
      ctx.strokeStyle = ui.hover.danger ? C.red : C.goldHi;
      ctx.lineWidth = 1.6 * u;
      ctx.beginPath();
      if (o.type === 'ball') ctx.arc(o.particles[0].x, o.particles[0].y, o.radius + 3 * u, 0, TAU);
      else {
        ctx.moveTo(o.particles[0].x, o.particles[0].y);
        for (let i = 1; i < 4; i++) ctx.lineTo(o.particles[i].x, o.particles[i].y);
        ctx.closePath();
      }
      ctx.stroke();
    }
    if (ui.hover?.rect) {
      const r = ui.hover.rect;
      ctx.strokeStyle = C.red;
      ctx.lineWidth = 1.6 * u;
      ctx.strokeRect(r.x, r.y, r.w, r.h);
    }
  }

  // ---------- text, in device pixels ----------

  function pill(text, x, y, colour) {
    ctx.font = `600 ${12 * dpr}px ${FONT}`;
    const w = ctx.measureText(text).width + 16 * dpr;
    const h = 24 * dpr;
    ctx.fillStyle = 'rgba(13,11,9,0.88)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = C.line2;
    ctx.lineWidth = dpr;
    ctx.strokeRect(x + dpr / 2, y + dpr / 2, w - dpr, h - dpr);
    ctx.fillStyle = colour;
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + 8 * dpr, y + h / 2 + 0.5 * dpr);
    return w;
  }

  function drawLabel(text, x, y) {
    ctx.font = `600 ${12 * dpr}px ${FONT}`;
    const w = ctx.measureText(text).width + 16 * dpr;
    const px = clamp(x + 14 * dpr, 4 * dpr, canvas.width - w - 4 * dpr);
    const py = clamp(y - 34 * dpr, 4 * dpr, canvas.height - 28 * dpr);
    pill(text, px, py, C.ivory);
  }

  /** The vital signs in brief, top left: the status in its colour, then the readings. */
  function drawHud(hud, level) {
    const colours = [C.green, C.goldHi, '#F0A057', C.red, C.mist];
    let x = 10 * dpr;
    hud.forEach((text, i) => {
      x += pill(text, x, 10 * dpr, i === 0 ? colours[level] || C.ivory : C.ivory) + 6 * dpr;
    });
    return x;
  }

  /** Pause, slow motion and gravity, top right; under the readings when there is no room. */
  function drawBadges(badges, hudRight) {
    if (!badges.length) return;
    ctx.font = `600 ${12 * dpr}px ${FONT}`;
    const widths = badges.map((text) => ctx.measureText(text).width + 16 * dpr);
    const total = widths.reduce((a, b) => a + b, 0) + 6 * dpr * (badges.length - 1);
    const below = canvas.width - 10 * dpr - total < hudRight;
    let x = below ? 10 * dpr : canvas.width - 10 * dpr - total;
    const y = below ? 40 * dpr : 10 * dpr;
    badges.forEach((text, i) => {
      pill(text, x, y, C.goldHi);
      x += widths[i] + 6 * dpr;
    });
  }

  return { resize, draw, scale };
}
