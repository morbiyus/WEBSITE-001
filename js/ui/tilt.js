// VAZEDGAME — pointer-driven 3D tilt. Sets --rx / --ry on the target (the
// CSS decides the transform). Off for touch screens and reduced motion.

export function tilt(area, target, { max = 10, baseX = 0, baseY = 0 } = {}) {
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!fine || reduced) return () => {};
  let frame = 0;
  let next = null;
  const apply = () => {
    frame = 0;
    if (!next) return;
    target.style.setProperty('--rx', `${next.rx.toFixed(2)}deg`);
    target.style.setProperty('--ry', `${next.ry.toFixed(2)}deg`);
  };
  const move = (e) => {
    const r = area.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    next = { rx: baseX - y * max, ry: baseY + x * max * 1.4 };
    target.classList.add('is-tracking');
    if (!frame) frame = requestAnimationFrame(apply);
  };
  const leave = () => {
    next = null;
    target.classList.remove('is-tracking');
    target.style.removeProperty('--rx');
    target.style.removeProperty('--ry');
  };
  area.addEventListener('pointermove', move);
  area.addEventListener('pointerleave', leave);
  return () => {
    cancelAnimationFrame(frame);
    area.removeEventListener('pointermove', move);
    area.removeEventListener('pointerleave', leave);
  };
}
