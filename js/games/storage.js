// Best scores live only in this browser (wrapped: storage can be unavailable).
export function readBest(key) {
  try {
    return parseInt(localStorage.getItem(key) || '0', 10) || 0;
  } catch {
    return 0;
  }
}

export function writeBest(key, value) {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // ignore: private mode or blocked storage
  }
}
