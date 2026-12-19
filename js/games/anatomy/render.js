// VAZEDGAME — Human Anatomy AZE: drawing the lab on a canvas.
//
// Everything is drawn in metres on a canvas scaled to device pixels, from
// photographs of real-looking things rendered by scripts/art3d/scenes/anatomy-*.mjs:
// an ivory teaching mannequin with brass ball joints, one picture per body part
// laid on its capsule (each part in four lights; the two nearest the room's
// light are mixed), a stone-tiled room with a black lacquer height ruler marked
// in brass, concrete, a steel table, wooden platforms, a leather medicine
// ball, a steel ball and a crate. The anatomy view turns the shell to smoked acrylic
// over a teaching skeleton and painted organs tinted by their health. Until
// the pictures have loaded the old flat drawing stands in.
//
// Blood, unless it is switched off: wounds are dark red and run down the
// shell, drops fly and stain the room, and stains dry darker. With it off, a
// wound is a hole in the shell with a pale rim. A bruise is a violet shade.

import { LAYERS, markPoint } from './lab.js';
import { FLOOR } from './scenes.js';

const C = {
  black: '#000000', onyx: '#0D0B09', onyx2: '#16130F', line: '#2B251D', line2: '#43392C',
  gold: '#D4AF37', goldHi: '#F5E4A0', goldLo: '#8A6A22',
  ivory: '#F3EBDC', ivoryFar: '#B5AA97', mist: '#A0968A', red: '#E0685A', green: '#7FC796',
};
const FONT = 'Archivo, system-ui, sans-serif';
const TAU = Math.PI * 2;
// Blood: fresh and wet, then dried; the dark of a wound.
const BLOOD_FRESH = [98, 9, 14];
const BLOOD_DRY = [50, 15, 12];
const BLOOD_SHINE = [226, 186, 176];
const WOUND = '#1C0405';
const DRY_TIME = 40; // s for a stain to dry dark
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
// Crash-test rings on the knees and elbows (flat drawing only).
const RINGS = { thighL: 'kneeL', thighR: 'kneeR', upperArmL: 'elbowL', upperArmR: 'elbowR' };

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

/** Gold while healthy, red as it fails, dark once lost. */
function organRgb(health) {
  const gold = [226, 188, 98];
  const red = [206, 80, 66];
  const lost = [72, 40, 34];
  return health >= 0.3 ? mix(gold, red, (1 - health) / 0.7) : mix(red, lost, (0.3 - health) / 0.3);
}
const organColour = (health, alpha) => rgba(organRgb(health), alpha);

// ---------- the pictures ----------

const ART = '/img/anatomy/';
// Each part's picture (scripts/art3d/scenes/anatomy-figure.mjs): its box in the
// part's frame in cm (x to the front, y up from its first point), its length
// standing in m (0: never stretched), and what each row of four lights shows.
const SPRITES = {
  head: { box: [-12.5, 15, -15, 15], rest: 0, rows: ['shell', 'bones', 'closed', 'lost', 'glass'] },
  neck: { box: [-7.5, 10, -25, -2.5], rest: 0.1811 },
  chest: { box: [-15, 17.5, -42.5, 7.5], rest: 0.27 },
  abdomen: { box: [-15, 15, -40, 12.5], rest: 0.25 },
  upperArm: { box: [-7.5, 7.5, -35, 7.5], rest: 0.2921 },
  forearm: { box: [-7.5, 10, -47.5, 5], rest: 0.2706 },
  thigh: { box: [-10, 10, -50, 10], rest: 0.4329 },
  shin: { box: [-10, 7.5, -47.5, 5], rest: 0.429 },
  foot: { box: [-7.5, 7.5, -25, 7.5], rest: 0.1713 },
};
const ROWS = ['shell', 'bones', 'glass'];
const ORGANS = ['brain', 'lungs', 'heart', 'liver', 'stomach', 'kidneys', 'intestines'];
const ORGAN_CELL = 0.26; // m across each organ's picture
const BALL_CELL = 0.2625; // m across each ball picture; the medicine ball is 0.22 across, the steel one 0.24
const CRATE = 0.49; // m across the crate's picture: the box and its skin
// Pixels per metre of the textures.
const TEX = { concrete: 512, steel: 320, wood: 320, ruler: 320 };
const ROOM = ['wall', 'concrete', 'steel', 'wood', 'ruler', 'balls', 'crate', 'organs'];
// The room's light, from the upper left (a unit vector, y down).
const LX = -0.6;
const LY = -0.8;
const SHADE = 18; // pixels per metre of the wall shadows: few, so they come out soft
const BACK = 0.07; // m of floor seen behind the line where things stand

function loadPicture(name) {
  return new Promise((ok, fail) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => ok(img);
    img.onerror = fail;
    img.src = `${ART}${name}.webp`;
  }).then((img) => (typeof createImageBitmap === 'function' ? createImageBitmap(img) : img));
}

function canvasOf(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

/** A texture mirrored across (and down), so that it tiles without a seam. */
function mirrored(img, across, down) {
  const w = img.width;
  const h = img.height;
  const c = canvasOf(w * (across ? 2 : 1), h * (down ? 2 : 1));
  const g = c.getContext('2d');
  for (const [fx, fy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    if ((fx && !across) || (fy && !down)) continue;
    g.setTransform(fx ? -1 : 1, 0, 0, fy ? -1 : 1, fx ? 2 * w : 0, fy ? 2 * h : 0);
    g.drawImage(img, 0, 0);
  }
  return c;
}

/** A sheet of cells drawn smaller, cell by cell: shrinking a picture on the fly would make it flicker. */
function shrunk(img, cols, rows, k) {
  const w = img.width / cols;
  const h = img.height / rows;
  const tw = Math.max(1, Math.round(w * Math.min(1, k)));
  const th = Math.max(1, Math.round(h * Math.min(1, k)));
  const c = canvasOf(tw * cols, th * rows);
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) g.drawImage(img, i * w, j * h, w, h, i * tw, j * th, tw, th);
  return c;
}

/** The picture a shade darker, for the far limbs. */
function darker(img) {
  const c = canvasOf(img.width, img.height);
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = 'rgba(18,12,8,0.34)';
  g.fillRect(0, 0, c.width, c.height);
  return c;
}

/** A ragged puff for smoke and dust, made once from many small blots. */
function puff(rgb) {
  const n = 128;
  const c = canvasOf(n, n);
  const g = c.getContext('2d');
  let seed = rgb[0] * 7 + 3;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 46; i++) {
    const a = rnd() * TAU;
    const d = n * 0.34 * Math.sqrt(rnd());
    const r = n * (0.05 + 0.11 * rnd()) * (1.15 - d / (n * 0.5));
    const x = n / 2 + Math.cos(a) * d;
    const y = n / 2 + Math.sin(a) * d;
    const lit = 1 + 0.35 * (0.5 - y / n) + 0.16 * (rnd() - 0.5); // lighter above
    const tone = rgb.map((v) => Math.round(v * lit));
    const grd = g.createRadialGradient(x, y, 0, x, y, r * 1.6);
    grd.addColorStop(0, rgba(tone, 0.2));
    grd.addColorStop(0.5, rgba(tone, 0.1));
    grd.addColorStop(1, rgba(tone, 0));
    g.fillStyle = grd;
    g.fillRect(0, 0, n, n);
  }
  return c;
}

/** A soft dark oval: the shadow where something meets a surface. */
function blot() {
  const c = canvasOf(64, 64);
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(0,0,0,1)');
  grd.addColorStop(0.5, 'rgba(0,0,0,0.55)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  return c;
}

/** Loads every picture; resolves with what the drawing needs, or with null if one is missing. */
async function loadArt() {
  const names = [...Object.keys(SPRITES), ...ROOM];
  const pics = await Promise.all(names.map(loadPicture));
  const get = Object.fromEntries(names.map((n, i) => [n, pics[i]]));
  return {
    ...get,
    tex: {
      concrete: mirrored(get.concrete, true, true),
      steel: mirrored(get.steel, true, false),
      wood: mirrored(get.wood, true, false),
      ruler: mirrored(get.ruler, false, true),
    },
    smoke: puff([46, 41, 37]),
    dust: puff([134, 120, 102]),
    blot: blot(),
  };
}

/** The moving things' pictures for a scale of s device pixels per metre: a little larger than shown, as they turn. */
function sized(art, s) {
  const k = (picture, metres) => (1.25 * s * metres) / picture;
  const parts = {};
  for (const [key, def] of Object.entries(SPRITES)) {
    const rows = def.rows || ROWS;
    const img = shrunk(art[key], 4, rows.length, k(art[key].width / 4, (def.box[1] - def.box[0]) / 100));
    parts[key] = {
      ...def, rows, img, w: img.width / 4, h: img.height / rows.length,
      far: ['upperArm', 'forearm', 'thigh', 'shin', 'foot'].includes(key) ? darker(img) : img,
    };
  }
  return {
    parts,
    organs: shrunk(art.organs, 4, ORGANS.length, k(art.organs.width / 4, ORGAN_CELL)),
    balls: shrunk(art.balls, 4, 1, k(art.balls.height, BALL_CELL)),
    crate: shrunk(art.crate, 1, 1, k(art.crate.width, CRATE)),
    steel: shrunk(art.tex.steel, 1, 1, s / TEX.steel),
    wood: shrunk(art.tex.wood, 1, 1, s / TEX.wood),
  };
}

const kindOf = (part) => part.id.replace(/[LR]$/, '');

/** Which two of the four lights to mix for a part in this frame, and how much of the second. */
function lights(f) {
  const lx = LX * f.fx + LY * f.fy;
  const ly = -(LX * f.ax + LY * f.ay);
  let t = (Math.atan2(ly, lx) - Math.PI / 4) / (Math.PI / 2);
  t = ((t % 4) + 4) % 4;
  const k = Math.floor(t);
  return [k, (k + 1) % 4, t - k];
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let dpr = 1;
  let s = 1;   // device pixels per metre
  let u = 1;   // one CSS pixel, in metres
  let backdrop = null;
  let backdropKey = '';
  const spins = new WeakMap();
  let art = null;
  let pics = null; // the moving things' pictures at this scale
  let boards = null; // and the platforms' fills
  const tinted = new Map();
  const seen = new WeakSet();
  let puffs = [];
  let shade = null;
  let sheet = null;

  loadArt().then((a) => {
    art = a;
    pics = null;
    backdrop = null;
  }).catch(() => {}); // a picture is missing: the flat drawing stays

  function resize(cssWidth, cssHeight, ratio, world) {
    dpr = ratio;
    canvas.width = Math.max(1, Math.round(cssWidth * ratio));
    canvas.height = Math.max(1, Math.round(cssHeight * ratio));
    s = canvas.width / world.width;
    u = dpr / s;
    shade = null;
    pics = null;
  }

  /** The scale the canvas is shown at, in CSS pixels per metre. */
  const scale = () => s / dpr;

  function draw({ lab, scan, effects, ui, badges = [], hud = [], level = 0 }) {
    const { world, body, anatomy } = lab;
    if (art && !pics) {
      pics = sized(art, s);
      boards = { wood: fill(ctx, pics.wood, pics.wood.width / 2), steel: fill(ctx, pics.steel, pics.steel.width / 2) };
      tinted.clear();
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    drawBackdrop(world);
    ctx.setTransform(s, 0, 0, s, 0, 0);
    ctx.lineJoin = 'round';
    const gore = lab.blood.enabled;
    if (art) {
      drawShadows(world, body);
      drawPlatforms(world);
    } else {
      drawRects(world);
    }
    if (gore) drawStains(world, lab.blood, false);
    if (art) drawContacts(world, body);
    drawObjects(world, body);
    if (art) drawMannequin(body, anatomy, scan, ui.hover?.part || null, gore);
    else drawFigure(body, anatomy, scan, ui.hover?.part || null, gore);
    if (gore) {
      drawStains(world, lab.blood, true); // pools spread out in front of what lies in them
      drawDrops(lab.blood);
    }
    drawEffects(effects, anatomy.now());
    drawUi(world, ui);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const hudRight = drawHud(hud, level);
    drawBadges(badges, hudRight);
    if (ui.hover?.label) drawLabel(ui.hover.label, ui.hover.x * s, ui.hover.y * s);
  }

  /** A picture as a fill in metres, `ppm` of its pixels to the metre; flat (below 1) presses it down, as a floor is seen. */
  function fill(g, img, ppm, flat = 1) {
    const p = g.createPattern(img, 'repeat');
    p.setTransform(new DOMMatrix([1 / ppm, 0, 0, flat / ppm, 0, 0]));
    return p;
  }

  // ---------- the room ----------

  /** The fixed parts of the room, so that the backdrop is painted again when the scene changes. */
  const solids = (world) => world.rects.filter((r) => !r.data.user);

  function drawBackdrop(world) {
    let key = `${canvas.width}x${canvas.height}/${world.width}x${world.height}/${art ? 1 : 0}`;
    if (art) key += solids(world).map((r) => `/${r.x.toFixed(3)},${r.y.toFixed(3)},${r.w.toFixed(3)},${r.h.toFixed(3)}`).join('');
    if (!backdrop || backdropKey !== key) {
      backdropKey = key;
      backdrop = canvasOf(canvas.width, canvas.height);
      if (art) paintRoom(backdrop.getContext('2d'), world);
      else paintBackdrop(backdrop.getContext('2d'), world);
    }
    ctx.drawImage(backdrop, 0, 0);
  }

  /** The room: a tiled wall in a pool of warm light, the ruler, and everything fixed, with its soft shadow. */
  function paintRoom(g, world) {
    const W = world.width;
    const H = world.height;
    const floorY = H - FLOOR;
    const foot = floorY - BACK;
    g.imageSmoothingQuality = 'high';
    g.setTransform(s, 0, 0, s, 0, 0);
    g.fillStyle = '#2B2622'; // the grout shows where tiles meet
    g.fillRect(0, 0, W, H);
    const T = 0.5;
    const tw = art.wall.width / 4;
    for (let j = 0; floorY - j * T > 0; j++) {
      for (let i = 0; i * T < W; i++) {
        const v = ((i * 7 + j * 13 + ((i * j) % 5)) % 4 + 4) % 4;
        g.drawImage(art.wall, v * tw, 0, tw, art.wall.height, i * T, floorY - (j + 1) * T, T + u * 0.5, T + u * 0.5);
      }
    }
    // The light falls off from the upper left.
    const pool = (x, y, size, stops) => {
      const p = g.createRadialGradient(x, y, 0, x, y, size);
      stops.forEach((c, i) => p.addColorStop(i / (stops.length - 1), `rgb(${c})`));
      return p;
    };
    const size = Math.hypot(W, H);
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = pool(W * 0.3, H * 0.08, size * 1.02, ['255,244,228', '176,162,146', '92,83,75', '46,41,38']);
    g.fillRect(0, 0, W, foot);
    g.globalCompositeOperation = 'source-over';
    paintRuler(g, floorY);
    paintSkirting(g, W, foot);
    paintFloor(g, W, H, foot);
    g.globalCompositeOperation = 'multiply';
    g.save();
    g.translate(0, foot);
    g.scale(1, 0.16);
    g.fillStyle = pool(W * 0.32, 1.1, W * 0.75, ['255,246,232', '190,178,164', '104,95,88']);
    g.fillRect(0, 0, W, (H - foot) / 0.16);
    g.restore();
    g.globalCompositeOperation = 'source-over';
    const fixed = solids(world);
    // Each fixed thing throws a soft shadow down and to the right on the wall; only the shadow is drawn.
    g.save();
    g.beginPath();
    g.rect(0, 0, W, foot);
    g.clip();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.shadowColor = 'rgba(0,0,0,0.55)';
    g.shadowBlur = 0.2 * s;
    g.shadowOffsetX = 0.13 * s;
    g.shadowOffsetY = 0.08 * s + 10 * canvas.height;
    g.fillStyle = '#000';
    for (const r of fixed) if (r.data.look !== 'floor') g.fillRect(r.x * s, (r.y - 10 * canvas.height / s) * s, r.w * s, r.h * s);
    g.restore();
    g.setTransform(s, 0, 0, s, 0, 0);
    for (const r of fixed) {
      if (r.data.look === 'floor') continue;
      if (r.y + r.h > floorY - 0.01) { // it stands on the floor
        g.globalAlpha = 0.75;
        g.drawImage(art.blot, r.x - 0.06, floorY - 0.035, r.w + 0.2, 0.075);
        g.globalAlpha = 1;
      }
      paintSolid(g, r, floorY);
    }
  }

  /** A low black skirting where the wall meets the floor. */
  function paintSkirting(g, W, foot) {
    const h = 0.1;
    const grd = g.createLinearGradient(0, foot - h, 0, foot);
    grd.addColorStop(0, '#3A342D');
    grd.addColorStop(0.12, '#1D1915');
    grd.addColorStop(1, '#0D0B09');
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(0, foot - h - 0.012, W, 0.012);
    g.fillStyle = grd;
    g.fillRect(0, foot - h, W, h);
  }

  /** The floor runs from the wall towards the camera: what lies below the line where things stand is its surface, foreshortened. */
  function paintFloor(g, W, H, foot) {
    g.save();
    g.translate(0, foot);
    g.fillStyle = fill(g, art.tex.concrete, TEX.concrete * 0.6, 0.24);
    g.fillRect(0, 0, W, H - foot);
    const grd = g.createLinearGradient(0, 0, 0, H - foot);
    grd.addColorStop(0, 'rgba(0,0,0,0.72)'); // no light gets into the corner
    grd.addColorStop(0.13, 'rgba(0,0,0,0.2)');
    grd.addColorStop(0.45, 'rgba(0,0,0,0)');
    grd.addColorStop(1, 'rgba(0,0,0,0.4)');
    g.fillStyle = grd;
    g.fillRect(0, 0, W, H - foot);
    g.restore();
  }

  /** A black lacquered ruler on the wall, from the floor up, its marks inlaid in brass; every metre numbered. */
  function paintRuler(g, floorY) {
    const x = 0.06;
    const w = Math.max(0.09, 26 * u);
    g.fillStyle = 'rgba(0,0,0,0.4)'; // its shadow, a step off the wall
    g.fillRect(x + w, 0, Math.max(1.5 * u, 0.012), floorY);
    g.save();
    g.translate(x, 0);
    g.fillStyle = fill(g, art.tex.ruler, art.tex.ruler.width / w);
    g.fillRect(0, 0, w, floorY);
    const grd = g.createLinearGradient(0, 0, 0, floorY);
    grd.addColorStop(0, 'rgba(0,0,0,0.25)');
    grd.addColorStop(1, 'rgba(0,0,0,0.55)');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, floorY);
    g.restore();
    const line = Math.max(u, 0.003);
    g.fillStyle = 'rgba(255,236,200,0.22)';
    g.fillRect(x, 0, line, floorY);
    for (let i = 1; floorY - i * 0.1 > 0; i++) {
      const y = floorY - i * 0.1;
      const metre = i % 10 === 0;
      const len = metre ? 1 : i % 5 === 0 ? 0.4 : 0.22;
      g.fillStyle = metre ? '#D9BC72' : 'rgba(201,166,92,0.8)';
      g.fillRect(x + w * (1 - len), y - line / 2, w * len, metre ? line * 1.6 : line);
    }
    // The numbers, in device pixels so that they stay sharp and readable on a phone.
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    const size = Math.max(0.05 * s, 12 * dpr);
    g.font = `700 ${size}px ${FONT}`;
    g.textBaseline = 'top';
    for (let m = 1; floorY - m > 0; m++) {
      const y = (floorY - m) * s + 4 * dpr;
      if (y < 40 * dpr) break; // the readings sit up there
      const tx = (x + w * 0.12) * s;
      g.fillStyle = '#E6CD8C';
      g.fillText(String(m), tx, y);
      const mx = tx + g.measureText(String(m)).width + size * 0.08;
      g.font = `600 ${size * 0.6}px ${FONT}`;
      g.fillStyle = '#B99A58';
      g.fillText('m', mx, y + size * 0.34);
      g.font = `700 ${size}px ${FONT}`;
    }
    g.restore();
  }

  /** Light along the top and the left, shade along the bottom and the right. */
  function bevel(g, r, top = 0.3) {
    const e = Math.max(u, 0.004);
    g.fillStyle = `rgba(255,238,210,${top})`;
    g.fillRect(r.x, r.y, r.w, e);
    g.fillStyle = `rgba(255,238,210,${top * 0.4})`;
    g.fillRect(r.x, r.y, e, r.h);
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(r.x, r.y + r.h - e, r.w, e);
    g.fillRect(r.x + r.w - e, r.y, e, r.h);
  }

  function shadeDown(g, r, from, to, y0 = r.y, y1 = r.y + r.h) {
    const grd = g.createLinearGradient(0, y0, 0, y1);
    grd.addColorStop(0, `rgba(0,0,0,${from})`);
    grd.addColorStop(1, `rgba(0,0,0,${to})`);
    g.fillStyle = grd;
    g.fillRect(r.x, r.y, r.w, r.h);
  }

  /** Something fixed: the steel table, the concrete stairs (one block, whatever its pieces) or the tower. */
  function paintSolid(g, r, floorY) {
    const look = r.data.look;
    if (look === 'table') {
      g.fillStyle = fill(g, art.tex.steel, TEX.steel);
      g.fillRect(r.x, r.y, r.w, r.h);
      if (r.w > r.h) {
        shadeDown(g, r, 0.05, 0.6);
        bevel(g, r, 0.5);
        return;
      }
      const tube = g.createLinearGradient(r.x, 0, r.x + r.w, 0);
      tube.addColorStop(0, 'rgba(0,0,0,0.5)');
      tube.addColorStop(0.3, 'rgba(255,240,220,0.12)');
      tube.addColorStop(0.6, 'rgba(0,0,0,0.25)');
      tube.addColorStop(1, 'rgba(0,0,0,0.75)');
      g.fillStyle = tube;
      g.fillRect(r.x, r.y, r.w, r.h);
      const top = { ...r, h: 0.2 };
      shadeDown(g, top, 0.6, 0); // the shade under the table top
      g.fillStyle = '#12100E'; // a rubber foot
      g.fillRect(r.x - 0.006, r.y + r.h - 0.03, r.w + 0.012, 0.03);
      return;
    }
    g.fillStyle = fill(g, art.tex.concrete, TEX.concrete);
    g.fillRect(r.x, r.y, r.w, r.h);
    const e = Math.max(u, 0.004);
    if (look === 'tower') {
      // The marks of the boards it was cast in, every half metre, and its edges.
      for (let y = r.y + 0.5; y < r.y + r.h - 0.05; y += 0.5) {
        g.fillStyle = 'rgba(0,0,0,0.3)';
        g.fillRect(r.x, y, r.w, e);
        g.fillStyle = 'rgba(255,238,210,0.07)';
        g.fillRect(r.x, y + e, r.w, e);
        g.fillStyle = 'rgba(0,0,0,0.4)';
        for (const x of [0.14, 0.86]) { g.beginPath(); g.arc(r.x + r.w * x, y - 0.25, 0.012, 0, TAU); g.fill(); } // tie holes
      }
      const side = g.createLinearGradient(r.x, 0, r.x + r.w, 0);
      side.addColorStop(0, 'rgba(255,240,220,0.08)');
      side.addColorStop(0.3, 'rgba(0,0,0,0)');
      side.addColorStop(1, 'rgba(0,0,0,0.42)');
      g.fillStyle = side;
      g.fillRect(r.x, r.y, r.w, r.h);
      g.fillStyle = 'rgba(255,238,210,0.14)';
      g.fillRect(r.x, r.y, e, r.h);
    } else {
      // The riser turns away from the light; a steel nosing guards the tread.
      g.fillStyle = 'rgba(0,0,0,0.45)';
      g.fillRect(r.x + r.w - e, r.y, e, Math.min(r.h, 0.2));
    }
    shadeDown(g, r, 0, 0.5, Math.min(r.y, floorY - 1.6), floorY);
    g.fillStyle = 'rgba(255,238,212,0.5)';
    g.fillRect(r.x, r.y, r.w, e * 1.2);
    g.fillStyle = 'rgba(255,238,212,0.1)';
    g.fillRect(r.x, r.y, r.w, 0.018);
    if (look === 'stairs') {
      const n = { x: r.x + r.w - 0.07, y: r.y, w: 0.07, h: 0.022 };
      g.fillStyle = fill(g, art.tex.steel, TEX.steel);
      g.fillRect(n.x, n.y, n.w, n.h);
      shadeDown(g, n, 0, 0.5);
    }
  }

  /** The player's platforms: dark boards between thin steel strips. */
  function drawPlatforms(world) {
    for (const r of world.rects) {
      if (!r.data.user) continue;
      ctx.save();
      ctx.translate(r.x, r.y);
      ctx.fillStyle = boards.wood;
      ctx.fillRect(0, 0, r.w, r.h);
      const strip = Math.min(0.014, r.h * 0.18);
      ctx.fillStyle = boards.steel;
      ctx.fillRect(0, 0, r.w, strip);
      ctx.fillRect(0, r.h - strip, r.w, strip);
      ctx.restore();
      shadeDown(ctx, r, 0, 0.35);
      bevel(ctx, r, 0.4);
    }
  }

  /** Soft shadows on the wall of what moves: the figure, the things and the platforms. */
  function drawShadows(world, body) {
    if (!shade) shade = canvasOf(world.width * SHADE, world.height * SHADE);
    const g = shade.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, shade.width, shade.height);
    g.setTransform(SHADE, 0, 0, SHADE, 0, 0);
    g.fillStyle = '#000';
    g.beginPath();
    for (const part of body.parts) capsulePath(g, part, part.r * 0.92);
    for (const obj of world.objects) {
      if (obj === body.obj) continue;
      if (obj.type === 'ball') {
        const p = obj.particles[0];
        g.moveTo(p.x + obj.radius, p.y);
        g.arc(p.x, p.y, obj.radius, 0, TAU);
      } else if (obj.type === 'box') {
        const q = obj.particles;
        g.moveTo(q[0].x, q[0].y);
        for (let i = 1; i < 4; i++) g.lineTo(q[i].x, q[i].y);
        g.closePath();
      }
    }
    for (const r of world.rects) if (r.data.user) g.rect(r.x, r.y, r.w, r.h);
    g.fill();
    const { width: W, height: H } = world;
    const floorY = H - FLOOR;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, floorY - BACK);
    ctx.clip();
    ctx.globalAlpha = 0.34;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(shade, 0.13, 0.08, W, H);
    ctx.restore();
  }

  /** Where a point comes near a surface below it: a soft dark contact on that surface. */
  function contact(world, x, y, size, strength) {
    let top = Infinity;
    for (const r of world.rects) if (x >= r.x && x <= r.x + r.w && r.y >= y - 0.02 && r.y < top) top = r.y;
    const d = top - y;
    if (!(d < 0.6)) return;
    const k = 1 - Math.max(0, d) / 0.6;
    const w = size + Math.max(0, d) * 0.5;
    ctx.globalAlpha = strength * k * k;
    ctx.drawImage(art.blot, x - w / 2 + w * 0.06, top - w * 0.11, w, w * 0.22);
  }

  function drawContacts(world, body) {
    ctx.save();
    for (const { pa, pb, r } of body.parts) for (const t of [0, 0.5, 1]) contact(world, pa.x + (pb.x - pa.x) * t, pa.y + (pb.y - pa.y) * t + r, 0.12 + r * 1.6, 0.34);
    for (const obj of world.objects) {
      if (obj === body.obj) continue;
      if (obj.type === 'ball') contact(world, obj.particles[0].x, obj.particles[0].y + obj.radius, obj.radius * 2.2, 0.9);
      else if (obj.type === 'box') for (const q of obj.particles) contact(world, q.x, q.y + obj.radius, 0.3, 0.55);
    }
    ctx.restore();
  }

  // ---------- the room, flat (before the pictures load) ----------

  function paintBackdrop(g, world) {
    const W = world.width;
    const H = world.height;
    g.fillStyle = C.black;
    g.fillRect(0, 0, backdrop.width, backdrop.height);
    g.setTransform(s, 0, 0, s, 0, 0);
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
      if (r.data.look === 'floor') {
        const g = ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
        g.addColorStop(0, C.onyx2);
        g.addColorStop(1, C.black);
        ctx.fillStyle = g;
      } else ctx.fillStyle = r.data.user ? '#1E1912' : '#1A1611';
      ctx.fillRect(r.x, r.y, r.w, r.h);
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
      const colour = rgba(mix(BLOOD_FRESH, BLOOD_DRY, dry), 0.94);
      const thick = Math.max(2.4 * u, Math.min(0.05, st.r * 0.28));
      ctx.fillStyle = colour;
      ctx.beginPath();
      if (art && st.side === 'top' && st.rect?.data.look === 'floor') {
        // Seen from a little above: each lies flat on the floor, some nearer than others.
        const y = st.y + 0.02 + 0.05 * Math.abs(Math.sin(st.born * 97 + st.x * 31));
        ctx.ellipse(st.x, y, st.r, thick / 2, 0, 0, TAU);
        ctx.fill();
        if (st.r > 0.05 && dry < 1) {
          ctx.strokeStyle = rgba(BLOOD_SHINE, 0.3 * (1 - dry));
          ctx.lineWidth = u;
          ctx.beginPath();
          ctx.ellipse(st.x, y, st.r * 0.78, thick * 0.32, 0, Math.PI * 1.1, Math.PI * 1.55);
          ctx.stroke();
        }
        continue;
      }
      if (st.side === 'top') ctx.ellipse(st.x, st.y, st.r, thick, 0, Math.PI, TAU);
      else if (st.side === 'bottom') ctx.ellipse(st.x, st.y, st.r, thick, 0, 0, Math.PI);
      else if (st.side === 'left') ctx.ellipse(st.x, st.y, thick, st.r, 0, Math.PI / 2, Math.PI * 1.5);
      else ctx.ellipse(st.x, st.y, thick, st.r, 0, -Math.PI / 2, Math.PI / 2);
      ctx.fill();
      if (st.side === 'top' && st.r > 0.05 && dry < 1) {
        // A wet shine along the top of a fresh pool, gone once it has dried.
        ctx.strokeStyle = rgba(BLOOD_SHINE, 0.3 * (1 - dry));
        ctx.lineWidth = u;
        ctx.beginPath();
        ctx.ellipse(st.x, st.y, st.r * 0.8, thick * 0.7, 0, Math.PI * 1.2, Math.PI * 1.6);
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
    if (pics) {
      // The medicine ball's leather turns as it rolls; its shading and sheen stay with the room's light.
      const n = pics.balls.height;
      const k = (BALL_CELL * (r / (heavy ? 0.12 : 0.11)) * s) / n;
      ctx.save();
      const layer = (frame, angle, mode) => {
        const z = frame ? k : k * 0.985; // the colour a hair smaller than its shading, or its edge shows
        const c = Math.cos(angle) * z;
        const sn = Math.sin(angle) * z;
        ctx.setTransform(c, sn, -sn, c, p.x * s, p.y * s);
        ctx.globalCompositeOperation = mode;
        ctx.drawImage(pics.balls, frame * n, 0, n, n, -n / 2, -n / 2, n, n);
      };
      if (heavy) layer(3, 0, 'source-over');
      else {
        layer(0, last.a, 'source-over');
        layer(1, 0, 'multiply');
        layer(2, 0, 'screen');
      }
      ctx.restore();
      return;
    }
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
  }

  function drawBox(obj) {
    const q = obj.particles;
    if (pics) {
      // The crate's picture laid on its four corners; the room's light over it.
      const n = pics.crate.width;
      const ex = [(q[1].x - q[0].x + q[2].x - q[3].x) / 2, (q[1].y - q[0].y + q[2].y - q[3].y) / 2];
      const ey = [(q[3].x - q[0].x + q[2].x - q[1].x) / 2, (q[3].y - q[0].y + q[2].y - q[1].y) / 2];
      const cx = (q[0].x + q[1].x + q[2].x + q[3].x) / 4;
      const cy = (q[0].y + q[1].y + q[2].y + q[3].y) / 4;
      const kx = (CRATE / Math.max(obj.w, 0.01)) * s / n;
      const ky = (CRATE / Math.max(obj.h, 0.01)) * s / n;
      ctx.save();
      ctx.setTransform(ex[0] * kx, ex[1] * kx, ey[0] * ky, ey[1] * ky, cx * s, cy * s);
      ctx.drawImage(pics.crate, -n / 2, -n / 2);
      ctx.beginPath();
      ctx.rect(-n / 2, -n / 2, n, n);
      ctx.setTransform(s, 0, 0, s, 0, 0);
      ctx.clip();
      const l = ctx.createLinearGradient(cx - 0.3, cy - 0.3, cx + 0.3, cy + 0.3);
      l.addColorStop(0, 'rgba(255,236,210,0.1)');
      l.addColorStop(1, 'rgba(0,0,0,0.32)');
      ctx.fillStyle = l;
      ctx.fillRect(cx - 0.4, cy - 0.4, 0.8, 0.8);
      ctx.restore();
      return;
    }
    ctx.beginPath();
    ctx.moveTo(q[0].x, q[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(q[i].x, q[i].y);
    ctx.closePath();
    ctx.fillStyle = '#1C170F';
    ctx.fill();
    ctx.strokeStyle = C.goldLo;
    ctx.lineWidth = 2 * obj.radius;
    ctx.stroke();
  }

  // ---------- the figure ----------

  function capsulePath(g, part, r) {
    const a = part.pa;
    const b = part.pb;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    if (dx * dx + dy * dy < 1e-10) {
      g.moveTo(a.x + r, a.y);
      g.arc(a.x, a.y, r, 0, TAU);
      return;
    }
    const ang = Math.atan2(dy, dx);
    g.moveTo(b.x + Math.cos(ang - Math.PI / 2) * r, b.y + Math.sin(ang - Math.PI / 2) * r);
    g.arc(b.x, b.y, r, ang - Math.PI / 2, ang + Math.PI / 2);
    g.arc(a.x, a.y, r, ang + Math.PI / 2, ang + Math.PI * 1.5);
    g.closePath();
  }

  /** How much longer a part is than it stands at rest. */
  const stretch = (f, spr) => (spr.rest ? clamp(f.len / spr.rest, 0.8, 1.25) : 1);

  /** Puts a part's picture on the part: its front along the part's front, its length along the axis. */
  function place(f, spr) {
    const k = stretch(f, spr);
    const [x0, x1, y0, y1] = spr.box.map((v) => v / 100);
    const mx = ((x1 - x0) * s) / spr.w;
    const my = ((y1 - y0) * k * s) / spr.h;
    ctx.setTransform(mx * f.fx, mx * f.fy, my * f.ax, my * f.ay,
      s * (f.ox + f.fx * x0 - f.ax * y1 * k), s * (f.oy + f.fy * x0 - f.ay * y1 * k));
  }

  function frameOf(img, spr, i) {
    ctx.drawImage(img, (i % 4) * spr.w, Math.floor(i / 4) * spr.h, spr.w, spr.h, 0, 0, spr.w, spr.h);
  }

  /** One row of a part's picture, its two nearest lights mixed. */
  function sprite(part, f, row, far) {
    const spr = pics.parts[kindOf(part)];
    const img = far ? spr.far : spr.img;
    const base = spr.rows.indexOf(row) * 4;
    const [a, b, t] = lights(f);
    const alpha = ctx.globalAlpha;
    place(f, spr);
    frameOf(img, spr, base + a);
    if (t > 0.02) {
      ctx.globalAlpha = alpha * t;
      frameOf(img, spr, base + b);
      ctx.globalAlpha = alpha;
    }
  }

  /** The acrylic: hardly any colour of its own, only its reflections over what is inside. */
  function glass(part, f, far) {
    const spr = pics.parts[kindOf(part)];
    const img = far ? spr.far : spr.img;
    const base = spr.rows.indexOf('glass') * 4;
    const [a, b, t] = lights(f);
    place(f, spr);
    ctx.globalAlpha = far ? 0.3 : 0.14;
    frameOf(img, spr, base + a);
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = (far ? 0.6 : 1) * (1 - t);
    frameOf(img, spr, base + a);
    ctx.globalAlpha = (far ? 0.6 : 1) * t;
    frameOf(img, spr, base + b);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  function drawMannequin(body, anatomy, scan, highlight, gore) {
    const v = anatomy.vitals();
    const eyes = v.dead ? 'lost' : v.conscious ? 'shell' : 'closed';
    ctx.save();
    for (const layer of LAYERS) {
      const parts = layer.parts.map((id) => body.part(id));
      for (const part of parts) {
        const f = body.frame(part);
        if (scan) drawInsideArt(body, anatomy, part, f, layer.far);
        else sprite(part, f, part.id === 'head' ? eyes : 'shell', layer.far);
        if (part.id === 'head' && !scan) drawEye(f, eyes);
      }
      if (scan) for (const part of parts) glass(part, body.frame(part), layer.far);
      for (const part of parts) layMarks(body, anatomy, part, scan, gore);
      for (const part of parts) if (part === highlight) light(part, body.frame(part));
    }
    ctx.restore();
  }

  /** The eye again over the picture, never finer than can be seen: a dark iris, a shut lid, or a lid sunk over a dull eye. */
  function drawEye(f, look) {
    ctx.setTransform(s * f.fx, s * f.fy, s * f.ax, s * f.ay, s * f.ox, s * f.oy); // x to the front, y down the face
    const x = 0.074;
    const y = -0.0125;
    if (look === 'shell') {
      ctx.fillStyle = 'rgba(22,15,10,0.92)';
      ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.0038, 0.8 * u), Math.max(0.006, 1.15 * u), 0, 0, TAU); ctx.fill();
      return;
    }
    const w = Math.max(0.011, 2 * u);
    const lost = look === 'lost';
    if (lost) {
      ctx.fillStyle = 'rgba(104,96,86,0.95)';
      ctx.beginPath(); ctx.ellipse(x, y, w * 0.8, Math.max(0.007, 1.4 * u), 0, 0, Math.PI); ctx.fill();
    }
    ctx.strokeStyle = lost ? 'rgba(44,32,24,0.9)' : 'rgba(64,44,30,0.9)';
    ctx.lineWidth = Math.max(0.0028, 0.8 * u);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - w, y - (lost ? 0 : 0.002));
    ctx.quadraticCurveTo(x, y + (lost ? -0.2 : 0.55) * w, x + w * 0.8, y - (lost ? 0 : 0.001));
    ctx.stroke();
    ctx.lineCap = 'butt';
  }

  /** The part the pointer is on: lit up, as if by a lamp held to it. */
  function light(part, f) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.28;
    sprite(part, f, 'shell', false);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  /** A part's bruises and wounds, kept within its outline: drawn on a sheet of their own, cut to the part's picture. */
  function layMarks(body, anatomy, part, scan, gore) {
    const marks = anatomy.partState(part.id).marks;
    if (!marks.length) return;
    const f = body.frame(part);
    const spr = pics.parts[kindOf(part)];
    if (!sheet || sheet.width < spr.w || sheet.height < spr.h) sheet = canvasOf(Math.max(sheet?.width || 0, spr.w), Math.max(sheet?.height || 0, spr.h));
    const g = sheet.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, sheet.width, sheet.height);
    const [x0, x1, y0, y1] = spr.box.map((v) => v / 100);
    const k = stretch(f, spr);
    const cx = spr.w / (x1 - x0);
    const cy = spr.h / (y1 - y0);
    g.setTransform(cx * f.fx, (cy * f.ax) / k, cx * f.fy, (cy * f.ay) / k,
      -cx * (f.fx * f.ox + f.fy * f.oy + x0), cy * (y1 - (f.ax * f.ox + f.ay * f.oy) / k));
    paintMarks(g, f, marks, anatomy.now(), scan, gore, 0.88);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(spr.img, 0, 0, spr.w, spr.h, 0, 0, spr.w, spr.h);
    place(f, spr);
    ctx.drawImage(sheet, 0, 0, spr.w, spr.h, 0, 0, spr.w, spr.h);
    ctx.setTransform(s, 0, 0, s, 0, 0);
  }

  /** The skeleton and the organs of a part, as they lie in the model. */
  function drawInsideArt(body, anatomy, part, f, far) {
    const st = anatomy.partState(part.id);
    drawBones(body, part, f, st, far); // cut open on this side, so that the organs lie in front
    for (const def of part.organs) drawOrgan(body.organAt(part, def.id), f, def.id, st.organs[def.id], far);
    ctx.setTransform(s, 0, 0, s, 0, 0);
    drawCracks(body, part, f, st);
  }

  function drawBones(body, part, f, st, far) {
    const broken = part.bone && st.bone.broken && !part.bone.spinal;
    if (!broken) sprite(part, f, 'bones', far);
    else {
      // A clean break: the lower end slipped aside and turned a little, both ends stained red.
      const b = body.boneSegment(part);
      const mx = (b.x0 + b.x1) / 2;
      const my = (b.y0 + b.y1) / 2;
      const gap = Math.max(0.006, 1.2 * u);
      const lower = turned(f, mx, my, 0.055);
      lower.ox += f.ax * gap + f.fx * 0.006;
      lower.oy += f.ay * gap + f.fy * 0.006;
      for (const [side, end] of [[-1, f], [1, lower]]) {
        ctx.save();
        ctx.setTransform(s, 0, 0, s, 0, 0);
        splinter(f, mx + (side > 0 ? f.ax * gap : 0), my + (side > 0 ? f.ay * gap : 0), side);
        ctx.clip();
        sprite(part, end, 'bones', far);
        ctx.restore();
      }
      ctx.setTransform(s, 0, 0, s, 0, 0);
      redden(mx + f.ax * gap / 2, my + f.ay * gap / 2, Math.max(b.rad * 3.4, 0.042, 5 * u));
    }
  }

  /** A part's frame turned by `angle` about (x, y). */
  function turned(f, x, y, angle) {
    const c = Math.cos(angle);
    const n = Math.sin(angle);
    const spin = (vx, vy) => [vx * c - vy * n, vx * n + vy * c];
    const [ox, oy] = spin(f.ox - x, f.oy - y);
    const [ax, ay] = spin(f.ax, f.ay);
    const [fx, fy] = spin(f.fx, f.fy);
    return { ...f, ox: x + ox, oy: y + oy, ax, ay, fx, fy };
  }

  /** One side of a splintered line across a part at (x, y), as a path: -1 above it, 1 below. */
  function splinter(f, x, y, side) {
    const to = (across, along) => ctx.lineTo(x + f.fx * across + f.ax * along, y + f.fy * across + f.ay * along);
    ctx.beginPath();
    to(-1, 0);
    for (const [across, along] of [[-0.03, 0], [-0.013, 0.007], [-0.004, -0.006], [0.005, 0.005], [0.013, -0.007], [0.03, 0], [1, 0]]) to(across, along);
    to(1, 2 * side);
    to(-1, 2 * side);
    ctx.closePath();
  }

  /** The red stain that marks a break: deep on the bone itself, faint round it. */
  function redden(x, y, r) {
    for (const [mode, strength, size] of [['multiply', 1, r], ['source-over', 0.3, r * 0.5]]) {
      const red = ctx.createRadialGradient(x, y, 0, x, y, size);
      red.addColorStop(0, `rgba(188,30,26,${strength})`);
      red.addColorStop(0.45, `rgba(188,34,28,${strength * 0.85})`);
      red.addColorStop(1, 'rgba(188,40,32,0)');
      ctx.globalCompositeOperation = mode;
      ctx.fillStyle = red;
      ctx.beginPath(); ctx.arc(x, y, size, 0, TAU); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  /** The red marks of a broken spine, skull or ribs. */
  function drawCracks(body, part, f, st) {
    if (part.bone?.spinal) {
      const b = body.boneSegment(part);
      if (st.bone.cord) {
        ctx.strokeStyle = 'rgba(190,44,38,0.9)';
        ctx.lineWidth = Math.max(1.4 * u, 0.005);
        segment(b.x0, b.y0, b.x1, b.y1);
      }
      if (st.bone.broken) crack((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, b.x1 - b.x0, b.y1 - b.y0, Math.max(2 * b.rad, 2.5 * u) * 2.2);
    }
    if (part.shell && st.shell.broken) {
      if (part.id === 'head') {
        const top = at(f, -0.84, 0.15);
        redden(top.x, top.y, Math.max(0.035, 4 * u));
        crack(top.x, top.y, f.fx, f.fy, part.r * 0.35);
      } else {
        for (const along of [0.4, 0.52]) {
          const p = at(f, along, 0.72);
          redden(p.x, p.y, Math.max(0.026, 3 * u));
          crack(p.x, p.y, f.ax, f.ay, 0.03);
        }
      }
    }
  }

  /** An organ's picture, tinted gold to red to dark by its health. */
  function drawOrgan(o, f, id, health, far) {
    const i = ORGANS.indexOf(id);
    if (i < 0) return;
    const n = pics.organs.width / 4;
    const [a, b, t] = lights(f);
    const level = Math.round(clamp(health, 0, 1) * 10);
    const m = (ORGAN_CELL * s) / n;
    ctx.setTransform(m * f.fx, m * f.fy, m * f.ax, m * f.ay,
      s * o.x - (m * (f.fx + f.ax) * n) / 2, s * o.y - (m * (f.fy + f.ay) * n) / 2);
    ctx.globalAlpha = far ? 0.7 : 1;
    ctx.drawImage(organPicture(i, a, level, n), 0, 0);
    if (t > 0.02) {
      ctx.globalAlpha = (far ? 0.7 : 1) * t;
      ctx.drawImage(organPicture(i, b, level, n), 0, 0);
    }
    ctx.globalAlpha = 1;
  }

  function organPicture(i, light, level, n) {
    const key = (i * 4 + light) * 11 + level;
    let c = tinted.get(key);
    if (!c) {
      c = canvasOf(n, n);
      const g = c.getContext('2d');
      g.drawImage(pics.organs, light * n, i * n, n, n, 0, 0, n, n);
      g.globalCompositeOperation = 'multiply';
      g.fillStyle = organColour(level / 10, 1);
      g.fillRect(0, 0, n, n);
      g.globalCompositeOperation = 'destination-in';
      g.drawImage(pics.organs, light * n, i * n, n, n, 0, 0, n, n);
      tinted.set(key, c);
    }
    return c;
  }

  // ---------- the figure, flat (before the pictures load) ----------

  function drawFigure(body, anatomy, scan, highlight, gore) {
    for (const layer of LAYERS) {
      const parts = layer.parts.map((id) => body.part(id));
      if (scan) {
        ctx.beginPath();
        for (const part of parts) capsulePath(ctx, part, part.r);
        ctx.fillStyle = layer.far ? 'rgba(181,170,151,0.08)' : 'rgba(243,235,220,0.12)';
        ctx.fill();
        ctx.strokeStyle = layer.far ? 'rgba(138,106,34,0.5)' : 'rgba(212,175,55,0.65)';
        ctx.lineWidth = u;
        ctx.stroke();
        for (const part of parts) drawInside(body, anatomy, part, layer.far);
      } else {
        ctx.beginPath();
        for (const part of parts) capsulePath(ctx, part, part.r + 1.6 * u);
        ctx.fillStyle = layer.far ? C.goldLo : C.gold;
        ctx.fill();
        ctx.beginPath();
        for (const part of parts) capsulePath(ctx, part, part.r);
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
      capsulePath(ctx, highlight, highlight.r + 2 * u);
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
    ctx.save();
    ctx.beginPath();
    capsulePath(ctx, part, part.r);
    ctx.clip();
    paintMarks(ctx, body.frame(part), marks, anatomy.now(), scan, gore);
    ctx.restore();
  }

  function paintMarks(g, f, marks, now, scan, gore, inset = 1) {
    for (const m of marks) {
      const p = markPoint(f, inset === 1 ? m : { ...m, off: clamp(m.off, -0.8, 0.8) * inset });
      if (m.kind === 'bruise') {
        if (scan) continue;
        const r = 0.025 + 0.04 * m.severity;
        const shadeOf = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
        shadeOf.addColorStop(0, `rgba(74,40,72,${0.2 + 0.45 * m.severity})`);
        shadeOf.addColorStop(0.6, `rgba(92,56,84,${0.1 + 0.22 * m.severity})`);
        shadeOf.addColorStop(1, 'rgba(92,60,84,0)');
        g.fillStyle = shadeOf;
        g.beginPath(); g.arc(p.x, p.y, r, 0, TAU); g.fill();
        continue;
      }
      const r = m.exit ? 0.016 : 0.012;
      if (gore && !scan) {
        // Blood round the hole, and a run down the shell that lengthens for a few seconds.
        const run = Math.min(0.09, 0.012 + (now - m.t) * 0.035);
        const trickle = g.createLinearGradient(p.x, p.y, p.x, p.y + run);
        trickle.addColorStop(0, rgba(BLOOD_FRESH, 0.92));
        trickle.addColorStop(1, rgba(BLOOD_FRESH, 0));
        g.strokeStyle = trickle;
        g.lineWidth = r * 1.1;
        g.lineCap = 'round';
        g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x, p.y + run); g.stroke();
        const halo = g.createRadialGradient(p.x, p.y, r * 0.5, p.x, p.y, r * 2.2);
        halo.addColorStop(0, rgba(BLOOD_FRESH, 0.7));
        halo.addColorStop(1, rgba(BLOOD_FRESH, 0));
        g.fillStyle = halo;
        g.beginPath(); g.arc(p.x, p.y, r * 2.2, 0, TAU); g.fill();
      }
      if (!gore) {
        hole(g, p, r, m.t);
        continue;
      }
      g.fillStyle = WOUND;
      g.beginPath(); g.arc(p.x, p.y, r, 0, TAU); g.fill();
      g.strokeStyle = rgba(BLOOD_FRESH, 1);
      g.lineWidth = 1.2 * u;
      g.stroke();
      g.fillStyle = rgba(BLOOD_SHINE, 0.35); // wet
      g.beginPath(); g.arc(p.x - r * 0.35, p.y - r * 0.35, r * 0.22, 0, TAU); g.fill();
    }
  }

  /** With the blood off: a hole punched in the shell, its rim chipped pale, a few cracks running from it. */
  function hole(g, p, r, seed) {
    g.strokeStyle = 'rgba(34,24,16,0.85)';
    g.lineWidth = Math.max(0.7 * u, 0.0025);
    g.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + Math.sin(seed * 13 + i * 5) * 0.5;
      const l = r * (2.1 + 0.9 * Math.sin(seed * 7 + i * 3));
      g.moveTo(p.x, p.y);
      g.lineTo(p.x + Math.cos(a) * l * 0.6, p.y + Math.sin(a) * l * 0.6);
      g.lineTo(p.x + Math.cos(a + 0.2) * l, p.y + Math.sin(a + 0.2) * l);
    }
    g.stroke();
    g.fillStyle = 'rgba(96,80,60,0.6)'; // the chipped edge, in shade above and lit below
    g.beginPath(); g.arc(p.x, p.y, r * 1.28, 0, TAU); g.fill();
    g.fillStyle = C.onyx;
    g.beginPath(); g.arc(p.x, p.y, r, 0, TAU); g.fill();
    g.strokeStyle = '#FFF6E2';
    g.lineWidth = Math.max(0.9 * u, r * 0.28);
    g.beginPath(); g.arc(p.x, p.y, r * 1.12, -0.35, Math.PI * 0.75); g.stroke();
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
    if (!v.conscious || v.dead) {
      const d = 0.016;
      ctx.beginPath();
      ctx.moveTo(eye.x - f.fx * d, eye.y - f.fy * d); ctx.lineTo(eye.x + f.fx * d, eye.y + f.fy * d);
      ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(eye.x, eye.y, Math.max(0.011, 1.6 * u), 0, TAU); ctx.fill();
    }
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

  /** A thin red break across a bone at (x, y); (dx, dy) is the bone's direction. */
  function crack(x, y, dx, dy, size) {
    const l = Math.hypot(dx, dy) || 1;
    const nx = -dy / l;
    const ny = dx / l;
    const tx = dx / l;
    const ty = dy / l;
    ctx.strokeStyle = 'rgba(184,40,34,0.95)';
    ctx.lineWidth = Math.max(1.2 * u, 0.003);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - nx * size + tx * size * 0.12, y - ny * size + ty * size * 0.12);
    ctx.lineTo(x - nx * size * 0.3 - tx * size * 0.12, y - ny * size * 0.3 - ty * size * 0.12);
    ctx.lineTo(x + nx * size * 0.3 + tx * size * 0.12, y + ny * size * 0.3 + ty * size * 0.12);
    ctx.lineTo(x + nx * size - tx * size * 0.12, y + ny * size - ty * size * 0.12);
    ctx.stroke();
    ctx.lineCap = 'butt';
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

  /** Smoke and dust that an effect leaves behind, drifting and thinning on the lab's clock. */
  function spawn(e, now) {
    const add = (x, y, n, { speed, r0, r1, life, rise = 0.05, dust = false, least = 0.4 }) => {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU;
        const v = speed * (least + (1 - least) * Math.random());
        puffs.push({
          x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7 - rise, r0: r0 * (0.7 + 0.6 * Math.random()), r1: r1 * (0.7 + 0.6 * Math.random()),
          born: now, life: life * (0.75 + 0.5 * Math.random()), dust, spin: Math.random() * TAU,
        });
      }
    };
    if (e.type === 'blast') {
      add(e.x, e.y, 12, { speed: e.r * 1.5, r0: 0.16, r1: e.r * 0.26, life: 1.3, dust: true, least: 0.1 });
      add(e.x, e.y, 26, { speed: e.r * 1.1, r0: 0.2, r1: e.r * 0.36, life: 2.3, rise: 0.22, least: 0 });
    } else if (e.type === 'shot') {
      add(e.x0, e.y0, 3, { speed: 0.15, r0: 0.02, r1: 0.08, life: 0.9, rise: 0.08 });
      for (const p of e.points) add(p.x, p.y, 3, { speed: 0.25, r0: 0.015, r1: 0.07, life: 0.8, dust: true });
    } else if (e.type === 'hit') {
      add(e.x, e.y, 4, { speed: 0.3, r0: 0.02, r1: 0.09, life: 0.7, dust: true });
    }
    if (puffs.length > 160) puffs = puffs.slice(-160);
  }

  function drawPuffs(now) {
    if (!puffs.length) return;
    puffs = puffs.filter((p) => now - p.born < p.life && now >= p.born - 0.1);
    ctx.save();
    for (const p of puffs) {
      const t = Math.max(0, now - p.born);
      const k = t / p.life;
      const go = (p.life * (1 - Math.exp((-3 * t) / p.life))) / 3; // slowing as it spreads
      const r = p.r0 + (p.r1 - p.r0) * (1 - (1 - k) * (1 - k));
      ctx.globalAlpha = Math.min(1, t / 0.04) * Math.pow(1 - k, 1.6) * (p.dust ? 0.8 : 0.9);
      const img = p.dust ? art?.dust : art?.smoke;
      const x = p.x + p.vx * go;
      const y = p.y + p.vy * go;
      if (img) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(p.spin + k * 0.5);
        ctx.drawImage(img, -r, -r, 2 * r, 2 * r);
        ctx.restore();
      } else {
        ctx.fillStyle = p.dust ? 'rgba(150,134,112,0.25)' : 'rgba(58,52,46,0.3)';
        ctx.beginPath(); ctx.arc(x, y, r * 0.6, 0, TAU); ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawEffects(effects, now) {
    for (const e of effects) {
      if (!seen.has(e)) {
        seen.add(e);
        spawn(e, now);
      }
    }
    drawPuffs(now);
    for (const e of effects) {
      const k = clamp(e.age / e.life, 0, 1);
      const a = 1 - k;
      if (e.type === 'shot') {
        // A faint trace of the shot's path, gone in a moment, and the muzzle's short flash.
        ctx.strokeStyle = `rgba(245,232,200,${0.5 * a * a * a})`;
        ctx.lineWidth = u;
        segment(e.x0, e.y0, e.x1, e.y1);
        flash(e.x0, e.y0, 0.07, e.age, 0.06);
      } else if (e.type === 'blast') {
        flash(e.x, e.y, e.r * 0.3, e.age, 0.1);
      } else if (e.type === 'heal') {
        ctx.strokeStyle = `rgba(127,199,150,${a * 0.8})`;
        ctx.lineWidth = 1.5 * u;
        ctx.beginPath(); ctx.arc(e.x, e.y, 0.06 + 0.22 * k, 0, TAU); ctx.stroke();
        const d = 0.035;
        ctx.beginPath();
        ctx.moveTo(e.x - d, e.y); ctx.lineTo(e.x + d, e.y);
        ctx.moveTo(e.x, e.y - d); ctx.lineTo(e.x, e.y + d);
        ctx.stroke();
      } else if (e.type === 'erase' || e.type === 'deny') {
        ctx.strokeStyle = `rgba(224,104,90,${a})`;
        ctx.lineWidth = 1.6 * u;
        const d = 0.05 + (e.type === 'erase' ? 0.06 * k : 0);
        ctx.beginPath();
        ctx.moveTo(e.x - d, e.y - d); ctx.lineTo(e.x + d, e.y + d);
        ctx.moveTo(e.x - d, e.y + d); ctx.lineTo(e.x + d, e.y - d);
        ctx.stroke();
      }
    }
  }

  /** A short warm flash, over in `span` seconds. */
  function flash(x, y, r, age, span) {
    if (age >= span) return;
    const a = 1 - age / span;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(255,246,226,${0.85 * a})`);
    g.addColorStop(0.4, `rgba(255,214,150,${0.35 * a})`);
    g.addColorStop(1, 'rgba(255,214,150,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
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
      ctx.strokeStyle = 'rgba(224,104,90,0.85)';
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
      ctx.fillStyle = p.ok ? 'rgba(212,175,55,0.12)' : 'rgba(224,104,90,0.12)';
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
      ctx.lineWidth = 1.4 * u;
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
    const r = 4 * dpr;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    ctx.fillStyle = 'rgba(12,9,7,0.86)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(212,175,55,0.32)';
    ctx.lineWidth = dpr;
    ctx.stroke();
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
    const colours = [C.green, C.goldHi, '#E8A060', C.red, C.mist];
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
