// VAZEDGAME — the PUBG UC cart and the UC orders this browser has placed.
// Both live in localStorage on this device only. An order keeps the random
// key the server gave for it: with that key the customer can withdraw the
// order in its first 15 seconds and later see its status.

const CART_KEY = 'vg-uc-cart';
const ORDERS_KEY = 'vg-uc-orders';
const MAX_QTY = 10;
const MAX_ORDERS = 12;
const KEEP_MS = 60 * 24 * 60 * 60 * 1000; // 60 days

const listeners = new Set();

function read(storageKey) {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) || '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function write(storageKey, value) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(value));
  } catch {
    // private mode or full storage: the cart still works for this page view
  }
}

const isLine = (l) => l && Number.isInteger(l.uc) && l.uc > 0 && Number.isInteger(l.qty) && l.qty > 0;

/** [{ uc, qty }] in the order the packages were added. */
export function getCart() {
  return read(CART_KEY).filter(isLine).map((l) => ({ uc: l.uc, qty: Math.min(l.qty, MAX_QTY) }));
}

function saveCart(lines) {
  write(CART_KEY, lines.filter((l) => l.qty > 0));
  listeners.forEach((fn) => fn(getCart()));
}

export function onCartChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function qtyOf(uc) {
  const line = getCart().find((l) => l.uc === uc);
  return line ? line.qty : 0;
}

/** Sets the quantity of one package (0 removes it). */
export function setQty(uc, qty) {
  const n = Math.max(0, Math.min(MAX_QTY, Math.round(qty)));
  const lines = getCart();
  const line = lines.find((l) => l.uc === uc);
  if (line) line.qty = n;
  else if (n > 0) lines.push({ uc, qty: n });
  saveCart(lines);
}

export const addOne = (uc) => setQty(uc, qtyOf(uc) + 1);
export const removeLine = (uc) => setQty(uc, 0);
export const clearCart = () => saveCart([]);
export const MAX_PER_PACKAGE = MAX_QTY;

/** Prices from the package list; lines for packages no longer on sale are skipped. */
export function cartTotals(lines, packages) {
  const price = new Map(packages.map((p) => [p.uc, p.price]));
  let total = 0;
  let totalUc = 0;
  let count = 0;
  for (const l of lines) {
    if (!price.has(l.uc)) continue;
    total += Math.round(price.get(l.uc) * 100) * l.qty;
    totalUc += l.uc * l.qty;
    count += l.qty;
  }
  return { total: total / 100, totalUc, count };
}

// ---------- orders placed from this browser ----------

export function getOrders() {
  const now = Date.now();
  return read(ORDERS_KEY).filter((o) => o && typeof o.id === 'string' && typeof o.key === 'string'
    && now - (o.placedAt || 0) < KEEP_MS);
}

export function saveOrder(order) {
  const others = getOrders().filter((o) => o.id !== order.id);
  write(ORDERS_KEY, [order, ...others].slice(0, MAX_ORDERS));
}

export function updateOrder(id, patch) {
  write(ORDERS_KEY, getOrders().map((o) => (o.id === id ? { ...o, ...patch } : o)));
}

export function forgetOrder(id) {
  write(ORDERS_KEY, getOrders().filter((o) => o.id !== id));
}
