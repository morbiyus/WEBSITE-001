// VAZEDGAME — the top-up carts (PUBG Mobile UC, Delta Force Delta Coins) and the
// orders this browser has placed. Each game has its own cart and order list.
// They live in localStorage on this device only. An order keeps the random
// key the server gave for it: with that key the customer can withdraw the
// order in its first 15 seconds and later see its status.
// `uc` is the amount of the game's currency in a package.

const MAX_QTY = 10;
const MAX_ORDERS = 12;
const KEEP_MS = 60 * 24 * 60 * 60 * 1000; // 60 days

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

/** The cart and the orders of one game, under its own two storage keys. */
function topupStore(cartKey, ordersKey) {
  const listeners = new Set();

  /** [{ uc, qty }] in the order the packages were added. */
  function getCart() {
    return read(cartKey).filter(isLine).map((l) => ({ uc: l.uc, qty: Math.min(l.qty, MAX_QTY) }));
  }

  function saveCart(lines) {
    write(cartKey, lines.filter((l) => l.qty > 0));
    listeners.forEach((fn) => fn(getCart()));
  }

  function onCartChange(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function qtyOf(uc) {
    const line = getCart().find((l) => l.uc === uc);
    return line ? line.qty : 0;
  }

  /** Sets the quantity of one package (0 removes it). */
  function setQty(uc, qty) {
    const n = Math.max(0, Math.min(MAX_QTY, Math.round(qty)));
    const lines = getCart();
    const line = lines.find((l) => l.uc === uc);
    if (line) line.qty = n;
    else if (n > 0) lines.push({ uc, qty: n });
    saveCart(lines);
  }

  const addOne = (uc) => setQty(uc, qtyOf(uc) + 1);
  const removeLine = (uc) => setQty(uc, 0);
  const clearCart = () => saveCart([]);

  // ---------- orders placed from this browser ----------

  function getOrders() {
    const now = Date.now();
    return read(ordersKey).filter((o) => o && typeof o.id === 'string' && typeof o.key === 'string'
      && now - (o.placedAt || 0) < KEEP_MS);
  }

  function saveOrder(order) {
    const others = getOrders().filter((o) => o.id !== order.id);
    write(ordersKey, [order, ...others].slice(0, MAX_ORDERS));
  }

  function updateOrder(id, patch) {
    write(ordersKey, getOrders().map((o) => (o.id === id ? { ...o, ...patch } : o)));
  }

  function forgetOrder(id) {
    write(ordersKey, getOrders().filter((o) => o.id !== id));
  }

  return {
    getCart, onCartChange, qtyOf, setQty, addOne, removeLine, clearCart, getOrders, saveOrder, updateOrder, forgetOrder,
  };
}

export const ucStore = topupStore('vg-uc-cart', 'vg-uc-orders');
export const deltaStore = topupStore('vg-delta-cart', 'vg-delta-orders');
