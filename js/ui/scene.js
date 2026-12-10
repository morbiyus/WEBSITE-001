// VAZEDGAME — the living background: a gold floor that recedes to a glowing
// horizon, with gold dust drifting through depth. The pointer and the scroll
// move the camera; warp() rushes the floor forward when the page changes.
// On game pages the scene holds one still frame so the game gets the CPU.

const FAR = 9;

/** A soft gold dot, drawn once and stamped for every particle. */
function goldSprite() {
  const sprite = document.createElement('canvas');
  sprite.width = 64;
  sprite.height = 64;
  const c = sprite.getContext('2d');
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255, 248, 222, 1)');
  g.addColorStop(0.18, 'rgba(245, 228, 160, 0.85)');
  g.addColorStop(0.45, 'rgba(212, 175, 55, 0.25)');
  g.addColorStop(1, 'rgba(212, 175, 55, 0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  return sprite;
}

function makeParticle(spawnFar) {
  return {
    x: (Math.random() * 2 - 1) * 3.2,
    y: (Math.random() * 2 - 1) * 2.2,
    z: spawnFar ? FAR - Math.random() * 1.5 : 0.4 + Math.random() * (FAR - 0.4),
    s: 0.5 + Math.random() * 1.3,
    tw: Math.random() * Math.PI * 2,
    rise: 0.02 + Math.random() * 0.05,
  };
}

export function createScene(canvas) {
  const ctx = canvas.getContext && canvas.getContext('2d');
  if (!ctx) return { warp() {}, setCalm() {} };
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const sprite = goldSprite();

  let W = 0;
  let H = 0;
  let mx = 0; // pointer, -1..1
  let my = 0;
  let camX = 0; // smoothed camera
  let camY = 0;
  let scrollY = window.scrollY;
  let scrollS = scrollY;
  let warp = 0; // 0..1 burst on a page change
  let travel = 0; // how far the floor has moved
  let last = 0;
  let running = false;
  let calm = false;
  let particles = [];

  function drawFloor() {
    const horizon = Math.max(H * 0.34, H * 0.6 - scrollS * 0.18) + camY * 10;
    const vx = W / 2 - camX * W * 0.06;
    const f = H * 0.9; // focal length
    const zNear = f / Math.max(1, H - horizon);

    const glow = ctx.createLinearGradient(0, horizon - 90, 0, horizon + 60);
    glow.addColorStop(0, 'rgba(212, 175, 55, 0)');
    glow.addColorStop(0.6, 'rgba(212, 175, 55, 0.10)');
    glow.addColorStop(0.75, 'rgba(245, 228, 160, 0.16)');
    glow.addColorStop(1, 'rgba(110, 22, 32, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, horizon - 90, W, 150);

    const line = ctx.createLinearGradient(0, horizon, W, horizon);
    line.addColorStop(0, 'rgba(245, 228, 160, 0)');
    line.addColorStop(0.5, 'rgba(245, 228, 160, 0.55)');
    line.addColorStop(1, 'rgba(245, 228, 160, 0)');
    ctx.fillStyle = line;
    ctx.fillRect(0, horizon - 0.5, W, 1);

    // Lines along the floor meet at the vanishing point.
    const fade = ctx.createLinearGradient(0, H, 0, horizon);
    fade.addColorStop(0, 'rgba(212, 175, 55, 0.30)');
    fade.addColorStop(0.55, 'rgba(212, 175, 55, 0.12)');
    fade.addColorStop(1, 'rgba(212, 175, 55, 0)');
    ctx.strokeStyle = fade;
    ctx.lineWidth = 1;
    ctx.beginPath();
    const shift = camX * 0.6;
    for (let i = -26; i <= 26; i += 1) {
      const sx = vx + (i * 0.9 + shift) * f / zNear;
      ctx.moveTo(sx, H);
      ctx.lineTo(vx, horizon);
    }
    ctx.stroke();

    // Lines across the floor travel toward the viewer.
    const spacing = 0.9;
    const off = travel % spacing;
    for (let k = 0; k < 40; k += 1) {
      const z = zNear + k * spacing - off;
      if (z <= zNear * 0.98) continue;
      if (z > FAR * 2.2) break;
      const y = horizon + f / z;
      if (y > H) continue;
      const a = Math.max(0, 0.26 * (1 - z / (FAR * 2.2)));
      ctx.strokeStyle = `rgba(212, 175, 55, ${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
  }

  function drawParticles(t, dt) {
    const f = W * 0.55;
    const speed = 0.18 + warp * 3.2;
    ctx.globalCompositeOperation = 'lighter';
    for (const p of particles) {
      if (dt) {
        p.z -= dt * speed;
        p.y -= dt * p.rise;
        if (p.z < 0.35 || p.y < -2.6) Object.assign(p, makeParticle(true));
      }
      const px = W / 2 + (p.x - camX * 0.5) * f / p.z;
      const py = H / 2 + (p.y - camY * 0.35 - scrollS * 0.0006) * f / p.z;
      if (px < -40 || px > W + 40 || py < -40 || py > H + 40) continue;
      const depth = 1 - p.z / FAR;
      const twinkle = 0.65 + 0.35 * Math.sin(t * 0.0016 + p.tw);
      const size = (p.s * 10) / p.z + 1.5;
      ctx.globalAlpha = Math.max(0, Math.min(1, Math.min(1, depth * 1.6) * twinkle));
      ctx.drawImage(sprite, px - size, py - size, size * 2, size * 2);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function draw(t, dt) {
    ctx.clearRect(0, 0, W, H);
    drawFloor();
    drawParticles(t, dt);
  }

  function frame(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    camX += (mx - camX) * 0.04;
    camY += (my - camY) * 0.04;
    scrollS += (scrollY - scrollS) * 0.08;
    warp *= 0.94;
    travel += dt * (0.35 + warp * 7);
    draw(now, dt);
    requestAnimationFrame(frame);
  }

  const shouldRun = () => !reduced.matches && !calm && !document.hidden;

  function sync() {
    if (shouldRun()) {
      if (running) return;
      running = true;
      last = 0;
      requestAnimationFrame(frame);
    } else {
      running = false;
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
    particles = Array.from({ length: W < 700 ? 55 : 130 }, () => makeParticle(false));
    if (!running) draw(0, 0);
  }

  window.addEventListener('resize', resize, { passive: true });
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
    /** The floor rushes forward and the dust speeds past. */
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
