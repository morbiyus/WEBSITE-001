// VAZEDGAME — the admin panel's list of every category's orders. Each
// category keeps its own list in /api/admin; here they become one list,
// newest first. An order is managed in its category's tab.

const topupTitle = (unit) => (o) => o.items.map((i) => `${i.uc} ${unit} × ${i.qty}`).join(', ');

/** tab: the category's key in the admin panel's tabs (js/views/admin.js). */
export const CATEGORIES = [
  {
    tab: 'sifarisler', label: 'Məhsul', query: 'view=orders',
    title: (o) => `${o.productTitle}, ${o.productPlatform}`,
    customer: (o) => o.customerUsername || o.customerEmail,
    price: (o) => o.unitPrice,
  },
  {
    tab: 'uc', label: 'PUBG Mobile UC', query: 'view=uc-orders&game=pubg-mobile',
    title: topupTitle('UC'), customer: (o) => o.phone, price: (o) => o.total,
  },
  {
    tab: 'delta', label: 'Delta Coin', query: 'view=uc-orders&game=delta-force',
    title: topupTitle('Delta Coin'), customer: (o) => o.phone, price: (o) => o.total,
  },
];

/** Where an order of the list is managed: its category's tab, with the order open. */
export const orderHref = (o) => `#/admin?bolme=${o.tab}&sifaris=${o.orderNo}`;

/**
 * → { orders, failed }: failed names the categories that did not load, so one
 * of them cannot hide the others. Throws only when none of them loads.
 */
export async function loadAllOrders(status, fetcher) {
  const results = await Promise.allSettled(CATEGORIES.map((c) => fetcher(`/api/admin?${c.query}${status ? `&status=${status}` : ''}`)));
  if (results.every((r) => r.status === 'rejected')) throw results[0].reason;
  const orders = results.flatMap((r, i) => {
    if (r.status === 'rejected') return [];
    const c = CATEGORIES[i];
    return (r.value.orders || []).map((o) => ({
      tab: c.tab, category: c.label, orderNo: o.orderNo, title: c.title(o), customer: c.customer(o),
      price: c.price(o), status: o.status, createdAt: o.createdAt,
    }));
  });
  orders.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return { orders, failed: CATEGORIES.filter((_, i) => results[i].status === 'rejected').map((c) => c.label) };
}
