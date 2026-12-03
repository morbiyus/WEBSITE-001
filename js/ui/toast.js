// VAZEDGAME — short status messages (announced to screen readers).
let timer = null;

export function toast(message, { tone = 'info' } = {}) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.dataset.tone = tone;
  el.classList.add('is-visible');
  clearTimeout(timer);
  timer = setTimeout(() => el.classList.remove('is-visible'), 4000);
}
