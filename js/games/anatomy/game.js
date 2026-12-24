// VAZEDGAME — Human Anatomy AZE: the game screen.
//
// A tool bar, the lab on a canvas and a side panel with the vital signs, the
// organs, the fractures and the event log. Mouse, touch and keyboard all
// work, and the pointer is turned into metres with the view the camera shows.
// The loop stops when the game is left (or its page is gone).

import { h, s as svg } from '../../lib/dom.js';
import { createLab, SCENES, OBJECTS } from './lab.js';
import { createRenderer } from './render.js';
import { createCamera, toWorld } from './camera.js';
import { focusKeepsKey } from './keys.js';

const TOOLS = [
  { id: 'grab', key: '1', name: 'Tut', hint: 'Bədəni və ya əşyanı tutub sürükləyin. Sürətlə buraxsanız, uçub gedəcək.',
    icon: 'M12 3v18M3 12h18M12 3l-2.5 2.5M12 3l2.5 2.5M12 21l-2.5-2.5M12 21l2.5-2.5M3 12l2.5-2.5M3 12l2.5 2.5M21 12l-2.5-2.5M21 12l-2.5 2.5' },
  { id: 'strike', key: '2', name: 'Zərbə', hint: 'Bədən hissəsinə basın və zərbənin istiqamətində sürüşdürün: nə qədər uzun, o qədər güclü. Toxunuş adi zərbədir.',
    icon: 'M12 2.5l1.9 5.2 5.4-1.6-3 4.8 4.9 2.6-5.5.9.5 5.6-4.2-3.7-4.2 3.7.5-5.6-5.5-.9 4.9-2.6-3-4.8 5.4 1.6z' },
  { id: 'pistol', key: '3', name: 'Tapança', hint: 'Silahın yerinə basın, nişan almaq üçün sürüşdürün, buraxanda atəş açılır. Fiqura toxunsanız, öndən həmin nöqtəyə atılır.',
    icon: 'M12 5a7 7 0 1 0 0 14a7 7 0 1 0 0-14M12 2v5M12 17v5M2 12h5M17 12h5M12 11.4v1.2' },
  { id: 'blast', key: '4', name: 'Partlayış', hint: 'Partlayışın olacağı yerə toxunun. Dalğa yaxındakı hər şeyi itələyir.',
    icon: 'M12 8.5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9L7 7M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1' },
  { id: 'top', key: '5', name: 'Top', hint: 'Yüngül top, 0,45 kq. Toxunun: qoyulur. Sürüşdürün: atılır.',
    icon: 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16M4.6 9c4.6 2 10.2 2 14.8 0M4.6 15c4.6-2 10.2-2 14.8 0' },
  { id: 'kure', key: '6', name: 'Kürə', hint: 'Ağır metal kürə, 8 kq. Toxunun: qoyulur. Sürüşdürün: atılır.',
    icon: 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16', fill: true },
  { id: 'qutu', key: '7', name: 'Qutu', hint: 'Qutu, 12 kq. Toxunun: qoyulur. Sürüşdürün: atılır.',
    icon: 'M4 4h16v16H4zM4 4l16 16M20 4L4 20' },
  { id: 'platform', key: '8', name: 'Platforma', hint: 'Platformanın ölçüsünü sürüşdürərək çəkin. Toxunuş standart platforma qoyur.',
    icon: 'M2 9h20v4H2zM6 13v7M18 13v7' },
  { id: 'erase', key: '9', name: 'Sil', hint: 'Silmək istədiyiniz əşyaya və ya öz qurduğunuz platformaya toxunun.',
    icon: 'M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5' },
  { id: 'heal', key: '0', name: 'Müalicə', hint: 'Sağaltmaq istədiyiniz bədən hissəsinə toxunun.',
    icon: 'M9.5 3.5h5v6h6v5h-6v6h-5v-6h-6v-5h6z' },
];

const GRAVITY = [
  { g: 9.81, name: 'Yer' },
  { g: 3.71, name: 'Mars' },
  { g: 1.62, name: 'Ay' },
];

const STATE = { standing: 'Ayaq üstə', down: 'Yerdə', rising: 'Qalxır', held: 'Havada' };
const MOTION = { none: 'Normal', legs: 'Ayaqlar iflicdir', full: 'Tam iflic' };
const SLOW = 0.25;
const BLOOD_KEY = 'vg_anatomy_blood'; // 'off' once a player turns blood off; on by default
const TAP = { mouse: 6, touch: 12 };     // CSS px a press may move and still be a tap
const SLOP = { mouse: 7, touch: 16 };    // CSS px of grace when picking things
const ECG_RATE = 100;                    // samples per second of game time
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** One heartbeat on the monitor, for a phase from 0 to 1. */
function ecgWave(u) {
  if (u < 0.1) return 0;
  if (u < 0.2) return 0.12 * Math.sin(((u - 0.1) / 0.1) * Math.PI);
  if (u < 0.24) return 0;
  if (u < 0.26) return -0.12 * ((u - 0.24) / 0.02);
  if (u < 0.29) return -0.12 + 1.12 * ((u - 0.26) / 0.03);
  if (u < 0.32) return 1 - 1.3 * ((u - 0.29) / 0.03);
  if (u < 0.35) return -0.3 + 0.3 * ((u - 0.32) / 0.03);
  if (u < 0.45) return 0;
  if (u < 0.65) return 0.25 * Math.sin(((u - 0.45) / 0.2) * Math.PI);
  return 0;
}

/** Whether blood was left on (wrapped: storage can be unavailable). */
function readBlood() {
  try {
    return localStorage.getItem(BLOOD_KEY) !== 'off';
  } catch {
    return true;
  }
}

function writeBlood(on) {
  try {
    localStorage.setItem(BLOOD_KEY, on ? 'on' : 'off');
  } catch {
    // ignore: private mode or blocked storage; the choice lasts while the page is open
  }
}

const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

function icon(tool) {
  return svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' },
    svg('path', {
      d: tool.icon, fill: tool.fill ? 'currentColor' : 'none', stroke: 'currentColor',
      'stroke-width': '1.7', 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
    }));
}

export function mountAnatomy(root) {
  let lab = null;
  let sizeKey = null;
  let sceneId = SCENES[0].id;
  let tool = 'grab';
  let scan = false;
  let paused = false;
  let slow = false;
  let gore = readBlood();
  let gravity = 0;
  let whole = false;  // the whole room in the picture, rather than the part round the figure
  let drag = null;
  let pointer = null; // the mouse over the canvas, in CSS px
  const camera = createCamera();
  const effects = [];
  const ui = { aim: null, swipe: null, throw: null, platform: null, hover: null };

  // ---------- the page ----------

  const canvas = h('canvas', { class: 'anatomy-canvas', role: 'img', 'aria-label': 'Anatomiya laboratoriyası: insan fiquru və alətlər' });
  const renderer = createRenderer(canvas);
  const wholeBtn = h('button', {
    type: 'button', class: 'anatomy-whole', 'aria-pressed': 'false', 'aria-label': 'Bütün otağı göstər', title: 'Bütün otaq (O)',
    onClick: () => setWhole(!whole),
  }, icon({ icon: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5' }));
  const stage = h('div', { class: 'anatomy-stage' }, canvas, wholeBtn);
  const hint = h('p', { class: 'anatomy-hint' });

  const toolButtons = new Map();
  const tools = h('div', { class: 'anatomy-tools', role: 'group', 'aria-label': 'Alətlər' },
    TOOLS.map((t) => {
      const b = h('button', {
        type: 'button', class: 'anatomy-tool', 'aria-pressed': 'false', title: `${t.name} (${t.key})`,
        onClick: () => selectTool(t.id),
      }, icon(t), h('span', null, t.name), h('kbd', { 'aria-hidden': 'true' }, t.key));
      toolButtons.set(t.id, b);
      return b;
    }));

  const scenePick = h('fieldset', { class: 'segmented anatomy-scenes' },
    h('legend', { class: 'visually-hidden' }, 'Səhnə'),
    SCENES.map((sc) => h('label', { class: 'segmented-option' },
      h('input', {
        type: 'radio', name: 'anatomy-scene', value: sc.id, checked: sc.id === sceneId,
        onChange: () => { sceneId = sc.id; rebuild({ overview: true }); },
      }),
      h('span', null, sc.name))));

  const toggle = (label, onClick) => h('button', { type: 'button', class: 'btn btn-ghost btn-small', 'aria-pressed': 'false', onClick }, label);
  const pauseBtn = toggle('Pauza', () => setPaused(!paused));
  const slowBtn = toggle('Yavaş', () => setSlow(!slow));
  const scanBtn = toggle('Anatomiya', () => setScan(!scan));
  const bloodBtn = toggle('Qan', () => setGore(!gore));
  const gravityBtn = h('button', { type: 'button', class: 'btn btn-ghost btn-small', onClick: () => setGravity(gravity + 1) });
  const healBtn = h('button', { type: 'button', class: 'btn btn-primary btn-small', onClick: healAll }, 'Hamısını müalicə et');
  const resetBtn = h('button', { type: 'button', class: 'btn btn-ghost btn-small', onClick: () => rebuild() }, 'Yenidən');

  const statusBadge = h('span', { class: 'anatomy-status', dataset: { level: '0' } });
  const alert = h('p', { class: 'anatomy-alert', hidden: true });
  const ecg = h('canvas', { class: 'anatomy-ecg', 'aria-hidden': 'true' });
  const vital = {};
  const vitalList = h('dl', { class: 'anatomy-vitals' },
    [['mind', 'Şüur'], ['pulse', 'Nəbz'], ['breathing', 'Tənəffüs'], ['oxygen', 'Oksigen (SpO₂)'],
      ['heart', 'Ürək'], ['motion', 'Hərəkət'], ['body', 'Bədən']].map(([id, label]) => {
      const dd = h('dd');
      const row = h('div', { class: 'anatomy-vital', dataset: { alert: 'false' } }, h('dt', null, label), dd);
      vital[id] = { row, dd };
      return row;
    }));
  const organRows = new Map();
  const organList = h('ul', { class: 'anatomy-organs' });
  const fractureList = h('ul', { class: 'anatomy-fractures' });
  const logList = h('ol', { class: 'anatomy-log', tabindex: '0', 'aria-label': 'Hadisələr jurnalı' });
  const announcer = h('p', { class: 'visually-hidden', 'aria-live': 'polite' });

  const panel = h('aside', { class: 'anatomy-panel', 'aria-label': 'Həyati göstəricilər' },
    h('div', { class: 'anatomy-panel-head' }, h('h2', null, 'Vəziyyət'), statusBadge),
    alert,
    ecg,
    vitalList,
    h('section', null, h('h3', null, 'Orqanlar'), organList),
    h('section', null, h('h3', null, 'Sınıqlar'), fractureList),
    h('section', null, h('h3', null, 'Hadisələr'), logList),
    announcer);

  const bar = h('div', { class: 'anatomy-bar' }, scenePick,
    h('div', { class: 'anatomy-actions' }, pauseBtn, slowBtn, gravityBtn, scanBtn, bloodBtn, healBtn, resetBtn));
  const main = h('div', { class: 'anatomy-main' },
    bar,
    tools,
    stage,
    hint);
  root.append(h('div', { class: 'anatomy' }, main, panel));

  // ---------- state ----------

  function selectTool(id) {
    tool = id;
    const def = TOOLS.find((t) => t.id === id);
    for (const [tid, b] of toolButtons) b.setAttribute('aria-pressed', String(tid === id));
    hint.textContent = def.hint;
    canvas.dataset.tool = id;
    cancelDrag();
  }

  function setPaused(on) {
    paused = on;
    pauseBtn.setAttribute('aria-pressed', String(on));
  }

  function setSlow(on) {
    slow = on;
    slowBtn.setAttribute('aria-pressed', String(on));
  }

  function setScan(on) {
    scan = on;
    scanBtn.setAttribute('aria-pressed', String(on));
  }

  function setWhole(on) {
    whole = on;
    wholeBtn.setAttribute('aria-pressed', String(on));
  }

  /** Blood on or off: off clears what there is; the choice is kept for next time. */
  function setGore(on) {
    gore = on;
    bloodBtn.setAttribute('aria-pressed', String(on));
    if (lab) lab.blood.enabled = on;
    writeBlood(on);
  }

  function setGravity(index) {
    gravity = index % GRAVITY.length;
    gravityBtn.textContent = `Cazibə: ${GRAVITY[gravity].name}`;
    if (lab) lab.world.gravity = GRAVITY[gravity].g;
  }

  function healAll() {
    if (!lab) return;
    lab.anatomy.healAll();
    const c = lab.body.points.chest;
    addEffect({ type: 'heal', x: c.x, y: c.y, life: 0.8 });
    updatePanel();
  }

  /** Builds the lab afresh: a wide room on a wide screen, a narrow one on a phone. A new room can be shown whole at first. */
  function rebuild({ overview = false } = {}) {
    cancelDrag();
    sizeKey = main.clientWidth < 560 ? 'narrow' : 'wide';
    // Shaped to the space it has: on a short, wide screen the room grows wider.
    const aspect = Math.max(200, main.clientWidth - 2) / roomHeight();
    lab = createLab({ scene: sceneId, screen: sizeKey, aspect, gravity: GRAVITY[gravity].g });
    lab.blood.enabled = gore;
    camera.start(lab, { overview: overview && !calm(), whole });
    effects.length = 0;
    logSig = '';
    fractureSig = null;
    seen = new Set();
    announcer.textContent = '';
    ecgBuf.fill(0);
    fit();
    updatePanel();
  }

  // ---------- sizing ----------

  let fitted = '';
  function fit() {
    if (!lab) return;
    const { width: W, height: H } = lab.world;
    const avail = Math.max(200, main.clientWidth - 2);
    const w = Math.floor(Math.min(avail, (roomHeight() * W) / H));
    const hgt = Math.round((w * H) / W);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    // A new size clears the canvas, so only an actual change resizes it.
    const key = `${w}x${hgt}@${dpr}/${W}x${H}`;
    if (key !== fitted) {
      fitted = key;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${hgt}px`;
      renderer.resize(w, hgt, dpr, lab.world);
    }
    const ew = Math.max(1, Math.round(ecg.clientWidth * dpr));
    const eh = Math.max(1, Math.round(ecg.clientHeight * dpr));
    if (ecg.width !== ew) ecg.width = ew;
    if (ecg.height !== eh) ecg.height = eh;
  }

  // As tall as the screen allows with the controls stacked with the canvas in view too:
  // everything above it, and the tools when they sit under it on a phone. The page's own
  // height stays put while a phone's address bar slides away, unlike innerHeight.
  function roomHeight() {
    const view = document.documentElement.clientHeight || window.innerHeight;
    const inset = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    // Layout offsets within the main column, which the page's entrance animation leaves alone.
    const above = stage.offsetTop;
    const below = Math.max(0, tools.offsetTop + tools.offsetHeight - stage.offsetTop - stage.offsetHeight);
    const frame = stage.offsetHeight - canvas.offsetHeight;
    return Math.max(240, view - inset - above - below - frame);
  }

  function onResize() {
    if (!lab || !main.clientWidth) return;
    // Turning a phone changes the room's shape: start the room again.
    if ((main.clientWidth < 560 ? 'narrow' : 'wide') !== sizeKey) rebuild({ overview: true });
    else fit();
  }
  // The column changes size with the window, and with its controls, which can grow after
  // the first fit (a web font arriving, a row of buttons wrapping) and leave less room.
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(onResize) : null;
  observer?.observe(main);
  window.addEventListener('resize', onResize);

  // ---------- pointer ----------

  /** Where a pointer is on the canvas, in CSS px, and the point of the room it shows there. */
  function onCanvas(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    return { width: r.width, px: clientX - r.left, py: clientY - r.top };
  }
  function pointAt(clientX, clientY) {
    const { width, px, py } = onCanvas(clientX, clientY);
    return toWorld(camera.view, width, px, py);
  }
  const kind = (e) => (e.pointerType === 'touch' || e.pointerType === 'pen' ? 'touch' : 'mouse');
  const slopOf = (e) => SLOP[kind(e)] / renderer.scale();
  const isTap = (d) => Math.hypot(d.cx - d.sx, d.cy - d.sy) < TAP[d.kind];

  function addEffect(e) {
    effects.push({ age: 0, ...e });
    if (effects.length > 40) effects.shift();
  }

  function onDown(e) {
    if (!lab || drag || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    const p = pointAt(e.clientX, e.clientY);
    const slop = slopOf(e);
    const d = {
      id: e.pointerId, kind: kind(e), tool, slop,
      x0: p.x, y0: p.y, x: p.x, y: p.y, sx: e.clientX, sy: e.clientY, cx: e.clientX, cy: e.clientY,
    };
    if (tool === 'grab') {
      const hit = lab.world.pick(p.x, p.y, slop);
      if (!hit) return;
      lab.world.grab(hit.shape, hit.s, p.x, p.y);
    } else if (tool === 'strike') {
      d.part = lab.pickPart(p.x, p.y, slop);
      if (!d.part) return;
    } else if (tool === 'blast') {
      lab.blast(p.x, p.y);
      addEffect({ type: 'blast', x: p.x, y: p.y, r: 2.5, life: 0.6 });
      updatePanel();
      return;
    } else if (tool === 'erase') {
      const gone = lab.erase(p.x, p.y, slop);
      addEffect({ type: gone ? 'erase' : 'deny', x: p.x, y: p.y, life: 0.4 });
      return;
    } else if (tool === 'heal') {
      if (lab.healAt(p.x, p.y, slop)) addEffect({ type: 'heal', x: p.x, y: p.y, life: 0.7 });
      updatePanel();
      return;
    }
    drag = d;
    canvas.dataset.dragging = 'true';
    canvas.setPointerCapture?.(e.pointerId);
    preview();
  }

  function onMove(e) {
    if (!lab) return;
    if (drag && e.pointerId === drag.id) {
      drag.cx = e.clientX; drag.cy = e.clientY;
      carry();
    } else if (!drag && e.pointerType === 'mouse') {
      pointer = { cx: e.clientX, cy: e.clientY };
    }
  }

  /** Where the drag has got to in the room: the pointer may have moved, or the camera under it. */
  function carry() {
    const p = pointAt(drag.cx, drag.cy);
    drag.x = p.x; drag.y = p.y;
    if (drag.tool === 'grab') lab.world.moveGrab(p.x, p.y);
    preview();
  }

  function onUp(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    endDrag();
    const from = { x: d.x0, y: d.y0 };
    const to = isTap(d) ? null : { x: d.x, y: d.y };
    if (d.tool === 'grab') {
      lab.world.release();
    } else if (d.tool === 'strike') {
      const blow = lab.strike(d.part, from, to);
      addEffect({ type: 'hit', x: blow.x, y: blow.y, life: 0.35 });
    } else if (d.tool === 'pistol') {
      const shot = lab.fire(from, to, { slop: d.slop });
      addEffect({
        type: 'shot', x0: shot.origin.x, y0: shot.origin.y, x1: shot.end.x, y1: shot.end.y, life: 0.5,
        points: shot.hits.flatMap((hit) => [hit.entry, hit.exit]).filter(Boolean),
      });
    } else if (OBJECTS[d.tool]) {
      lab.spawn(d.tool, from, to);
    } else if (d.tool === 'platform') {
      if (!lab.placePlatform(from, to)) addEffect({ type: 'deny', x: (d.x0 + d.x) / 2, y: (d.y0 + d.y) / 2, life: 0.5 });
    }
    updatePanel();
  }

  function endDrag() {
    drag = null;
    delete canvas.dataset.dragging;
    ui.aim = null; ui.swipe = null; ui.throw = null; ui.platform = null;
  }

  function cancelDrag() {
    if (drag?.tool === 'grab' && lab) lab.world.release();
    endDrag();
  }

  function onCancel(e) {
    if (drag && e.pointerId === drag.id) cancelDrag();
  }

  function onLeave(e) {
    if (e.pointerType === 'mouse') pointer = null;
  }

  /** Where a ray from (x, y) along (dx, dy) first meets something, or the room's edge. */
  function rayEnd(x, y, dx, dy) {
    const hit = lab.world.raycast(x, y, dx, dy, 60)[0];
    if (hit) return { x: hit.x, y: hit.y };
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const { width: W, height: H } = lab.world;
    let t = 60;
    if (ux > 0) t = Math.min(t, (W - x) / ux); else if (ux < 0) t = Math.min(t, -x / ux);
    if (uy > 0) t = Math.min(t, (H - y) / uy); else if (uy < 0) t = Math.min(t, -y / uy);
    return { x: x + ux * t, y: y + uy * t };
  }

  function preview() {
    ui.aim = null; ui.swipe = null; ui.throw = null; ui.platform = null;
    if (!drag) return;
    const tap = isTap(drag);
    const { x0, y0, x, y } = drag;
    if (drag.tool === 'pistol') {
      const end = tap ? { x: x0, y: y0 } : rayEnd(x0, y0, x - x0, y - y0);
      ui.aim = { x0, y0, x1: end.x, y1: end.y };
    } else if (drag.tool === 'strike') {
      if (!tap) ui.swipe = { x0, y0, x1: x, y1: y };
    } else if (OBJECTS[drag.tool]) {
      const o = OBJECTS[drag.tool];
      ui.throw = { x0, y0, r: o.radius, box: drag.tool === 'qutu', w: o.w, h: o.h, ...(tap ? {} : { x1: x, y1: y }) };
    } else if (drag.tool === 'platform') {
      const x1 = tap ? x0 + 0.6 : x;
      const y1 = tap ? y0 + 0.075 : y;
      const fromX = tap ? x0 - 0.6 : x0;
      const fromY = tap ? y0 - 0.075 : y0;
      ui.platform = {
        x: Math.min(fromX, x1), y: Math.min(fromY, y1), w: Math.abs(x1 - fromX), h: Math.abs(y1 - fromY),
        ok: !lab.body.parts.some((part) => near(part, Math.min(fromX, x1), Math.min(fromY, y1), Math.max(fromX, x1), Math.max(fromY, y1))),
      };
    }
  }

  function near(part, x0, y0, x1, y1) {
    const m = part.r + 0.03;
    for (let i = 0; i <= 8; i++) {
      const px = part.pa.x + ((part.pb.x - part.pa.x) * i) / 8;
      const py = part.pa.y + ((part.pb.y - part.pa.y) * i) / 8;
      if (px > x0 - m && px < x1 + m && py > y0 - m && py < y1 + m) return true;
    }
    return false;
  }

  /** What the mouse points at: a part (with its organ or bone in the anatomy view), an object or a platform. */
  function hover() {
    ui.hover = null;
    if (!pointer || drag) return;
    const slop = SLOP.mouse / renderer.scale();
    const { x, y } = pointAt(pointer.cx, pointer.cy);
    if (tool !== 'erase' && !OBJECTS[tool] && tool !== 'platform' && tool !== 'blast') {
      const part = lab.pickPart(x, y, slop);
      if (part) {
        ui.hover = { part, x, y, label: describe(part, x, y) };
        return;
      }
    }
    if (tool === 'grab' || tool === 'erase') {
      const obj = lab.pickObject(x, y, slop);
      if (obj) {
        ui.hover = { obj, x, y, danger: tool === 'erase', label: obj.data.name };
        return;
      }
    }
    if (tool === 'erase') {
      const rect = [...lab.world.rects].reverse().find((r) => r.data.user && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
      if (rect) ui.hover = { rect, x, y, label: 'Platforma' };
    }
  }

  function describe(part, x, y) {
    const st = lab.anatomy.partState(part.id);
    if (scan) {
      for (const def of part.organs) {
        const o = lab.body.organAt(part, def.id);
        if (Math.hypot(x - o.x, y - o.y) <= o.r + 0.01) return `${def.name} · ${Math.round(st.organs[def.id] * 100)}%`;
      }
      if (part.bone) {
        const b = lab.body.boneSegment(part);
        if (segDist(x, y, b) <= b.rad + 0.02) return `${part.bone.name} · ${st.bone.broken ? 'sınıb' : 'sağlam'}`;
      }
      if (part.shell) return `${part.shell.name} · ${st.shell.broken ? 'sınıb' : 'sağlam'}`;
    }
    const holes = st.marks.filter((m) => m.kind === 'hole' && !m.exit).length;
    const notes = [st.bone?.broken && 'sınıq', holes && `${holes} yara`].filter(Boolean);
    return [part.name, ...notes].join(' · ');
  }

  function segDist(x, y, b) {
    const dx = b.x1 - b.x0;
    const dy = b.y1 - b.y0;
    const l2 = dx * dx + dy * dy;
    const t = l2 < 1e-12 ? 0 : Math.max(0, Math.min(1, ((x - b.x0) * dx + (y - b.y0) * dy) / l2));
    return Math.hypot(x - (b.x0 + dx * t), y - (b.y0 + dy * t));
  }

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onCancel);
  canvas.addEventListener('pointerleave', onLeave);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // ---------- keyboard ----------

  function onKey(e) {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (focusKeepsKey(e.target, key)) return;
    const pick = TOOLS.find((x) => x.key === key);
    if (pick) {
      selectTool(pick.id);
      e.preventDefault();
      return;
    }
    if (key === ' ') {
      setPaused(!paused);
      e.preventDefault();
      return;
    }
    if (key === 'Escape') {
      cancelDrag();
      return;
    }
    const action = { s: () => setSlow(!slow), g: () => setGravity(gravity + 1), a: () => setScan(!scan), o: () => setWhole(!whole), q: () => setGore(!gore), h: healAll, r: () => rebuild() }[key];
    if (action) {
      action();
      e.preventDefault();
    }
  }
  document.addEventListener('keydown', onKey);

  // ---------- the panel ----------

  let logSig = '';
  let fractureSig = null;
  let seen = new Set();
  const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };
  const setAlert = (id, on) => { vital[id].row.dataset.alert = String(on); };

  function updatePanel() {
    if (!lab) return;
    const A = lab.anatomy;
    const v = A.vitals();
    setText(statusBadge, v.status.text);
    statusBadge.dataset.level = String(v.status.level);
    const warn = v.dead
      ? 'Həyat əlamətləri yoxdur. “Hamısını müalicə et” ilə reanimasiya edin.'
      : v.status.level >= 3 ? 'Vəziyyət kritikdir: təcili müalicə lazımdır.' : '';
    setText(alert, warn);
    alert.hidden = !warn;
    setText(vital.mind.dd, v.conscious ? `${v.mind} · ${v.consciousness}%` : v.mind);
    setAlert('mind', !v.conscious);
    setText(vital.pulse.dd, v.pulse > 0 ? `${v.pulse} /dəq` : 'Yoxdur');
    setAlert('pulse', v.pulse === 0 || v.pulse > 120);
    setText(vital.breathing.dd, v.breathing > 0 ? `${v.breathing} /dəq` : 'Yoxdur');
    setAlert('breathing', v.breathing === 0);
    setText(vital.oxygen.dd, `${v.oxygen}%`);
    setAlert('oxygen', v.oxygen < 90);
    setText(vital.heart.dd, v.heartBeating ? 'Döyünür' : 'Dayanıb');
    setAlert('heart', !v.heartBeating);
    setText(vital.motion.dd, MOTION[v.paralysis]);
    setAlert('motion', v.paralysis !== 'none');
    setText(vital.body.dd, STATE[lab.body.state] || '');

    for (const o of A.organs()) {
      let row = organRows.get(o.id);
      if (!row) {
        const fill = h('span', { class: 'anatomy-meter-fill' });
        const value = h('span', { class: 'anatomy-organ-value' });
        const li = h('li', { class: 'anatomy-organ' },
          h('span', { class: 'anatomy-organ-name' }, o.name), h('span', { class: 'anatomy-meter', 'aria-hidden': 'true' }, fill), value);
        row = { li, fill, value };
        organRows.set(o.id, row);
        organList.append(li);
      }
      const pct = Math.round(o.health * 100);
      setText(row.value, `${pct}%`);
      row.fill.style.width = `${pct}%`;
      row.li.dataset.level = o.health >= 0.75 ? 'ok' : o.health >= 0.3 ? 'hurt' : 'lost';
    }

    const broken = A.fractures();
    const fsig = broken.join('|');
    if (fsig !== fractureSig) {
      fractureSig = fsig;
      fractureList.replaceChildren(...(broken.length
        ? broken.map((name) => h('li', null, name))
        : [h('li', { class: 'anatomy-none' }, 'Sınıq yoxdur')]));
    }

    const lsig = A.log.map((e) => `${e.id}:${e.count}`).join(',');
    if (lsig !== logSig) {
      logSig = lsig;
      const recent = A.log.slice(-30).reverse();
      logList.replaceChildren(...(recent.length
        ? recent.map((e) => h('li', { dataset: { kind: e.kind } },
          h('span', { class: 'anatomy-log-time' }, clock(e.t)),
          h('span', null, e.text),
          e.count > 1 ? h('span', { class: 'anatomy-log-count' }, `×${e.count}`) : null))
        : [h('li', { class: 'anatomy-none' }, 'Hələ heç nə olmayıb.')]));
      const fresh = A.log.filter((e) => !seen.has(e.id));
      for (const e of fresh) seen.add(e.id);
      if (fresh.length) announcer.textContent = fresh.map((e) => e.text).join('. ');
    }
  }

  // ---------- the heart monitor ----------

  const ecgBuf = new Float32Array(300);
  let ecgHead = 0;
  let ecgPhase = 0;
  let ecgAcc = 0;
  const ecgCtx = ecg.getContext('2d');

  function advanceEcg(dt, pulse) {
    ecgAcc += dt * ECG_RATE;
    while (ecgAcc >= 1) {
      ecgAcc -= 1;
      if (pulse > 0) ecgPhase = (ecgPhase + pulse / 60 / ECG_RATE) % 1;
      ecgBuf[ecgHead] = pulse > 0 ? ecgWave(ecgPhase) : 0;
      ecgHead = (ecgHead + 1) % ecgBuf.length;
    }
  }

  function drawEcg(pulse) {
    const W = ecg.width;
    const H = ecg.height;
    if (W < 2 || H < 2) return;
    ecgCtx.clearRect(0, 0, W, H);
    ecgCtx.strokeStyle = 'rgba(95,208,138,0.08)';
    ecgCtx.lineWidth = 1;
    ecgCtx.beginPath();
    for (let x = 0; x < W; x += W / 12) { ecgCtx.moveTo(x, 0); ecgCtx.lineTo(x, H); }
    for (let y = 0; y < H; y += H / 4) { ecgCtx.moveTo(0, y); ecgCtx.lineTo(W, y); }
    ecgCtx.stroke();
    ecgCtx.strokeStyle = pulse > 0 ? '#5FD08A' : '#FF6B5E';
    ecgCtx.lineWidth = Math.max(1, W / 220);
    ecgCtx.lineJoin = 'round';
    ecgCtx.beginPath();
    const n = ecgBuf.length;
    const base = H * 0.62;
    const amp = H * 0.5;
    for (let i = 0; i < n; i++) {
      const v = ecgBuf[(ecgHead + i) % n];
      const x = (i / (n - 1)) * W;
      const y = base - v * amp;
      if (i) ecgCtx.lineTo(x, y); else ecgCtx.moveTo(x, y);
    }
    ecgCtx.stroke();
  }

  // ---------- the loop ----------

  let raf = 0;
  let last = performance.now();
  let panelClock = 0;
  let detached = 0;
  let disposed = false;

  function frame(now) {
    raf = requestAnimationFrame(frame);
    // The router may drop a page without calling its cleanup: stop on our own.
    if (!root.isConnected) {
      if (++detached > 120) dispose();
      return;
    }
    detached = 0;
    const real = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (!lab) {
      if (main.clientWidth > 0) rebuild({ overview: true });
      if (!lab) return;
    }
    const dt = paused ? 0 : real * (slow ? SLOW : 1);
    if (dt > 0) lab.step(dt);
    camera.update(real, lab, {
      played: dt, tool, drag: Boolean(drag), whole, still: calm(), pixels: canvas.width,
      hold: drag?.tool === 'grab' ? onCanvas(drag.cx, drag.cy) : null,
    });
    if (drag) carry();
    for (const e of effects) e.age += dt;
    for (let i = effects.length - 1; i >= 0; i--) if (effects[i].age >= effects[i].life) effects.splice(i, 1);
    const v = lab.anatomy.vitals();
    advanceEcg(dt, v.pulse);
    hover();
    const hud = [v.status.text, v.pulse > 0 ? `Nəbz ${v.pulse}` : 'Nəbz yoxdur', `SpO₂ ${v.oxygen}%`];
    const badges = [paused && 'Pauza', slow && 'Yavaş ×¼', gravity > 0 && `Cazibə: ${GRAVITY[gravity].name}`].filter(Boolean);
    renderer.draw({ lab, view: camera.view, scan, effects, ui, badges, hud, level: v.status.level });
    drawEcg(v.pulse);
    panelClock += real;
    if (panelClock >= 0.2) {
      panelClock = 0;
      updatePanel();
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(raf);
    document.removeEventListener('keydown', onKey);
    window.removeEventListener('resize', onResize);
    observer?.disconnect();
  }

  selectTool(tool);
  setGravity(0);
  bloodBtn.setAttribute('aria-pressed', String(gore));
  raf = requestAnimationFrame(frame);
  return dispose;
}
