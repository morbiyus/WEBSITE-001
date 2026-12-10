// VAZEDGAME — the living background: deep space. A still sky of far stars
// with the Milky Way across it, nearer stars drifting toward the viewer, a
// dark planet whose horizon catches a gold sunrise, and now and then a
// shooting star. The pointer and the scroll move the camera; warp() jumps to
// light speed when the page changes. On game pages and with reduced motion
// the scene holds one still frame.

const FAR = 10;
const PAD = 48; // the far sky is painted larger than the screen for parallax

const rand = (a, b) => a + Math.random() * (b - a);
const clamp01 = (v) => Math.max(0, Math.min(1, v));

// White, cool blue and gold stars.
const TINTS = [[255, 255, 255], [196, 214, 255], [255, 228, 160]];

function sprite([r, g, b]) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const x = c.getContext('2d');
  const grad = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.16, `rgba(${r}, ${g}, ${b}, 0.9)`);
  grad.addColorStop(0.42, `rgba(${r}, ${g}, ${b}, 0.22)`);
  grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
  x.fillStyle = grad;
  x.fillRect(0, 0, 64, 64);
  return c;
}

function pickTint() {
  const n = Math.random();
  return n < 0.16 ? 2 : n < 0.42 ? 1 : 0;
}

function makeStar(spawnFar) {
  return {
    x: rand(-4.2, 4.2),
    y: rand(-2.8, 2.8),
    z: spawnFar ? rand(FAR - 1.5, FAR) : rand(0.6, FAR),
    s: rand(0.45, 1.5),
    tw: rand(0, Math.PI * 2),
    tint: pickTint(),
  };
}

/** The far sky: thousands of fixed stars and the Milky Way, painted once. */
function paintSky(w, h, dpr) {
  const sky = document.createElement('canvas');
  const sw = w + PAD * 2;
  const sh = h + PAD * 2;
  sky.width = Math.round(sw * dpr);
  sky.height = Math.round(sh * dpr);
  const c = sky.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0);

  // The band runs from upper left to the right side, behind the content.
  const ax = sw * -0.05;
  const ay = sh * 0.12;
  const bx = sw * 1.05;
  const by = sh * 0.68;
  const len = Math.hypot(bx - ax, by - ay);
  const nx = -(by - ay) / len;
  const ny = (bx - ax) / len;
  const along = (t, off) => [ax + (bx - ax) * t + nx * off, ay + (by - ay) * t + ny * off];

  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 46; i += 1) {
    const [x, y] = along(Math.random(), rand(-40, 40));
    const r = rand(70, 180);
    const warm = Math.random() < 0.35;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, warm ? 'rgba(236, 196, 150, 0.05)' : 'rgba(132, 120, 220, 0.055)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  c.globalCompositeOperation = 'source-over';
  // Dark dust lanes down the middle of the band.
  for (let i = 0; i < 18; i += 1) {
    const [x, y] = along(Math.random(), rand(-14, 14));
    const r = rand(40, 90);
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(3, 4, 12, 0.32)');
    g.addColorStop(1, 'rgba(3, 4, 12, 0)');
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }

  const dot = (x, y, size, alpha, [r, g, b]) => {
    c.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
    c.beginPath();
    c.arc(x, y, size, 0, Math.PI * 2);
    c.fill();
  };
  // Stars everywhere, and many more along the band.
  const count = Math.round((sw * sh) / 1700);
  for (let i = 0; i < count; i += 1) {
    dot(rand(0, sw), rand(0, sh), rand(0.25, 0.95), rand(0.18, 0.85), TINTS[pickTint()]);
  }
  for (let i = 0; i < count * 0.9; i += 1) {
    const spread = (Math.random() + Math.random() + Math.random() - 1.5) * 90;
    const [x, y] = along(Math.random(), spread);
    dot(x, y, rand(0.2, 0.7), rand(0.15, 0.6), TINTS[pickTint()]);
  }
  // A few bright stars with four-point spikes.
  for (let i = 0; i < Math.max(5, Math.round(count / 160)); i += 1) {
    const x = rand(0, sw);
    const y = rand(0, sh * 0.78);
    const [r, g, b] = TINTS[pickTint()];
    const len2 = rand(7, 15);
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      const lg = c.createLinearGradient(x - dx * len2, y - dy * len2, x + dx * len2, y + dy * len2);
      lg.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0)`);
      lg.addColorStop(0.5, `rgba(${r}, ${g}, ${b}, 0.75)`);
      lg.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
      c.strokeStyle = lg;
      c.lineWidth = 0.8;
      c.beginPath();
      c.moveTo(x - dx * len2, y - dy * len2);
      c.lineTo(x + dx * len2, y + dy * len2);
      c.stroke();
    }
    dot(x, y, 1.3, 0.95, [r, g, b]);
  }
  return sky;
}

export function createScene(canvas) {
  const ctx = canvas.getContext && canvas.getContext('2d');
  if (!ctx) return { warp() {}, setCalm() {} };
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const sprites = TINTS.map(sprite);

  let W = 0;
  let H = 0;
  let sky = null;
  let mx = 0; // pointer, -1..1
  let my = 0;
  let camX = 0; // smoothed camera
  let camY = 0;
  let scrollY = window.scrollY;
  let scrollS = scrollY;
  let warp = 0; // 0..1 burst on a page change
  let last = 0;
  let running = false;
  let calm = false;
  let stars = [];
  let shooters = [];
  let nextShot = 0;

  function drawSky() {
    if (!sky) return;
    const lift = Math.min(PAD * 0.9, scrollS * 0.03);
    ctx.drawImage(sky, -PAD - camX * 16, -PAD - camY * 10 - lift, W + PAD * 2, H + PAD * 2);
  }

  function drawStars(t, dt) {
    const f = W * 0.6;
    const speed = 0.22 + warp * 10;
    const ox = camX * 0.6;
    const oy = camY * 0.4 + scrollS * 0.0004;
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const p of stars) {
      if (dt) {
        p.z -= dt * speed;
        if (p.z < 0.3) Object.assign(p, makeStar(true));
      }
      const px = W / 2 + ((p.x - ox) * f) / p.z;
      const py = H / 2 + ((p.y - oy) * f) / p.z;
      if (px < -60 || px > W + 60 || py < -60 || py > H + 60) {
        if (dt) Object.assign(p, makeStar(true));
        continue;
      }
      const depth = 1 - p.z / FAR;
      const twinkle = 0.62 + 0.38 * Math.sin(t * 0.0021 + p.tw);
      const alpha = clamp01(depth * 1.5) * twinkle;
      const size = (p.s * 6) / p.z + 0.7;
      if (warp > 0.06) {
        // Light speed: each star draws the line it has just flown.
        const z2 = p.z + warp * 2.6;
        const qx = W / 2 + ((p.x - ox) * f) / z2;
        const qy = H / 2 + ((p.y - oy) * f) / z2;
        const [r, g, b] = TINTS[p.tint];
        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${(alpha * Math.min(1, warp * 1.4)).toFixed(3)})`;
        ctx.lineWidth = Math.max(0.6, size * 0.45);
        ctx.beginPath();
        ctx.moveTo(qx, qy);
        ctx.lineTo(px, py);
        ctx.stroke();
      }
      ctx.globalAlpha = alpha;
      ctx.drawImage(sprites[p.tint], px - size, py - size, size * 2, size * 2);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawShooters(now, dt) {
    if (dt && now > nextShot) {
      shooters.push({
        x: rand(W * 0.25, W * 1.05), y: rand(-30, H * 0.3),
        vx: -rand(760, 1080), vy: rand(260, 430), life: 0, max: rand(0.7, 1.15),
      });
      nextShot = now + rand(6500, 14000);
    }
    if (!shooters.length) return;
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    shooters = shooters.filter((s) => {
      if (dt) {
        s.life += dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
      }
      if (s.life >= s.max) return false;
      const a = Math.sin((Math.PI * s.life) / s.max);
      const v = Math.hypot(s.vx, s.vy);
      const tail = 150 * a + 30;
      const tx = s.x - (s.vx / v) * tail;
      const ty = s.y - (s.vy / v) * tail;
      const g = ctx.createLinearGradient(s.x, s.y, tx, ty);
      g.addColorStop(0, `rgba(255, 250, 230, ${(0.95 * a).toFixed(3)})`);
      g.addColorStop(0.25, `rgba(245, 222, 150, ${(0.45 * a).toFixed(3)})`);
      g.addColorStop(1, 'rgba(245, 222, 150, 0)');
      ctx.strokeStyle = g;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.globalAlpha = a;
      ctx.drawImage(sprites[2], s.x - 6, s.y - 6, 12, 12);
      ctx.globalAlpha = 1;
      return true;
    });
    ctx.globalCompositeOperation = 'source-over';
  }

  /** A dark planet rising from below; its horizon catches a gold sunrise. */
  function drawPlanet(t) {
    const R = Math.max(W * 1.15, 980);
    const top = H * 0.8 + Math.min(scrollS * 0.35, H * 0.45);
    const cx = W * 0.5 - camX * 20;
    const cy = top + R + camY * 6;
    if (cy - R > H + 140) return;

    const halo = ctx.createRadialGradient(cx, cy, R - 6, cx, cy, R + 150);
    halo.addColorStop(0, 'rgba(255, 214, 128, 0.36)');
    halo.addColorStop(0.07, 'rgba(236, 176, 92, 0.17)');
    halo.addColorStop(0.32, 'rgba(110, 100, 220, 0.07)');
    halo.addColorStop(1, 'rgba(60, 60, 170, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, R + 150, 0, Math.PI * 2);
    ctx.fill();

    const body = ctx.createRadialGradient(cx - R * 0.25, cy - R * 0.95, R * 0.05, cx, cy, R);
    body.addColorStop(0, '#18204A');
    body.addColorStop(0.45, '#0A0E26');
    body.addColorStop(1, '#03040B');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();

    // Air on the limb, then faint bands that show the curve.
    const air = ctx.createRadialGradient(cx, cy, R - 70, cx, cy, R);
    air.addColorStop(0, 'rgba(90, 120, 255, 0)');
    air.addColorStop(0.75, 'rgba(90, 120, 255, 0.08)');
    air.addColorStop(1, 'rgba(255, 214, 150, 0.22)');
    ctx.fillStyle = air;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1;
    for (const [d, a] of [[34, 0.07], [78, 0.05], [140, 0.035]]) {
      ctx.strokeStyle = `rgba(150, 170, 255, ${a})`;
      ctx.beginPath();
      ctx.arc(cx, cy, R - d, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
    }

    // The sunrise sits on the horizon to the right of centre.
    const sunX = W * 0.7 - camX * 20;
    const sunY = cy - Math.sqrt(Math.max(0, R * R - (sunX - cx) ** 2));
    const breath = 0.88 + 0.12 * Math.sin(t * 0.0007);
    const rim = ctx.createLinearGradient(cx - R * 0.7, 0, cx + R * 0.7, 0);
    rim.addColorStop(0, 'rgba(245, 228, 160, 0.06)');
    rim.addColorStop(clamp01((sunX - (cx - R * 0.7)) / (R * 1.4)), `rgba(255, 246, 214, ${(0.95 * breath).toFixed(3)})`);
    rim.addColorStop(1, 'rgba(245, 228, 160, 0.06)');
    ctx.strokeStyle = rim;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy, R, Math.PI * 1.02, Math.PI * 1.98);
    ctx.stroke();

    ctx.globalCompositeOperation = 'lighter';
    const sun = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, 280);
    sun.addColorStop(0, `rgba(255, 248, 226, ${(0.75 * breath).toFixed(3)})`);
    sun.addColorStop(0.08, `rgba(255, 220, 140, ${(0.38 * breath).toFixed(3)})`);
    sun.addColorStop(0.4, 'rgba(230, 160, 80, 0.08)');
    sun.addColorStop(1, 'rgba(230, 160, 80, 0)');
    ctx.fillStyle = sun;
    ctx.fillRect(sunX - 280, sunY - 280, 560, 560);
    const streak = ctx.createLinearGradient(sunX - W * 0.45, 0, sunX + W * 0.45, 0);
    streak.addColorStop(0, 'rgba(255, 236, 190, 0)');
    streak.addColorStop(0.5, `rgba(255, 244, 214, ${(0.55 * breath).toFixed(3)})`);
    streak.addColorStop(1, 'rgba(255, 236, 190, 0)');
    ctx.fillStyle = streak;
    ctx.fillRect(sunX - W * 0.45, sunY - 1, W * 0.9, 2);
    ctx.globalCompositeOperation = 'source-over';
  }

  function draw(t, dt) {
    ctx.clearRect(0, 0, W, H);
    drawSky();
    drawStars(t, dt);
    drawShooters(t, dt);
    drawPlanet(t);
  }

  function frame(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    camX += (mx - camX) * 0.04;
    camY += (my - camY) * 0.04;
    scrollS += (scrollY - scrollS) * 0.08;
    warp *= 0.93;
    draw(now, dt);
    requestAnimationFrame(frame);
  }

  const shouldRun = () => !reduced.matches && !calm && !document.hidden;

  function sync() {
    if (shouldRun()) {
      if (running) return;
      running = true;
      last = 0;
      nextShot = performance.now() + rand(2500, 6000);
      requestAnimationFrame(frame);
    } else {
      running = false;
      warp = 0;
      shooters = [];
      scrollS = scrollY;
      draw(0, 0);
    }
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sky = paintSky(W, H, dpr);
    stars = Array.from({ length: W < 700 ? 70 : 170 }, () => makeStar(false));
    if (!running) draw(0, 0);
  }

  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resize, 120);
  }, { passive: true });
  window.addEventListener('pointermove', (e) => {
    mx = (e.clientX / W - 0.5) * 2;
    my = (e.clientY / H - 0.5) * 2;
  }, { passive: true });
  window.addEventListener('scroll', () => {
    scrollY = window.scrollY;
    if (!running) {
      scrollS = scrollY;
      draw(0, 0);
    }
  }, { passive: true });
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener?.('change', sync);

  resize();
  sync();

  return {
    /** Light speed: the stars stretch into lines for a moment. */
    warp() {
      if (shouldRun()) warp = 1;
    },
    /** Calm: one still frame and no animation loop (used on game pages). */
    setCalm(on) {
      calm = Boolean(on);
      sync();
    },
  };
}
