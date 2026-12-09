// Human Anatomy AZE: which keys the focused element keeps for itself.
// A field for typing keeps every key; a button or a choice keeps Space, which presses
// it, and lets the game have the rest, so shortcuts still work after a click on a scene.

const PRESSED = new Set(['button', 'submit', 'reset', 'radio', 'checkbox', 'image', 'file', 'color', 'range']);

export function focusKeepsKey(target, key) {
  if (!target) return false;
  if (target.isContentEditable || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') return true;
  if (target.tagName === 'INPUT') {
    const type = String(target.type || 'text').toLowerCase();
    return PRESSED.has(type) ? key === ' ' : true;
  }
  return target.tagName === 'BUTTON' && key === ' ';
}
