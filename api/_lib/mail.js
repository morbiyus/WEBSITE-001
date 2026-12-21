/**
 * VAZEDGAME — tells the seller about a new top-up order by e-mail (Resend).
 *
 * Optional: with RESEND_API_KEY and ORDER_NOTIFY_EMAIL unset, nothing is
 * sent and the order still appears in the admin panel. Without a domain
 * verified in Resend, the sender must stay onboarding@resend.dev and the
 * recipient must be the e-mail address of the Resend account itself.
 *
 *   RESEND_API_KEY      Resend API key (Vercel: Sensitive)
 *   ORDER_NOTIFY_EMAIL  where orders go, e.g. the seller's Gmail
 *   ORDER_MAIL_FROM     optional, e.g. "VAZEDGAME <sifaris@your-domain.az>"
 *
 * Customer data only ever travels inside the message itself; logs get the
 * order number and the HTTP status, never an address or a phone number.
 */

import { topupGame } from './store.js';

const TIMEOUT_MS = 8000;

export function mailConfig() {
  const key = (process.env.RESEND_API_KEY || '').trim();
  const to = (process.env.ORDER_NOTIFY_EMAIL || '').trim();
  if (!key || !to) return null;
  const from = (process.env.ORDER_MAIL_FROM || '').trim() || 'VAZEDGAME <onboarding@resend.dev>';
  return { key, to, from };
}

const esc = (value) => String(value).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const money = (n) => `${(Number(n) || 0).toFixed(2).replace('.', ',')} ₼`;

/** Subject, plain text and HTML for one order. */
export function ucOrderMail(order, game = topupGame()) {
  const lines = order.items.map((i) => `${i.uc} ${game.unit} × ${i.qty} — ${money(i.price * i.qty)}`);
  const when = new Date(order.createdAt).toLocaleString('az-AZ', { timeZone: 'Asia/Baku' });
  const subject = `Yeni ${game.unit} sifarişi #${order.orderNo}: ${order.totalUc} ${game.unit}, ${money(order.total)}`;
  const text = [
    `Yeni ${game.name} ${game.unit} sifarişi #${order.orderNo}`,
    '',
    `${game.idLabel}: ${order.pubgId}`,
    `E-poçt: ${order.email}`,
    `Mobil nömrə: ${order.phone}`,
    '',
    ...lines,
    `Cəmi: ${order.totalUc} ${game.unit}, ${money(order.total)}`,
    '',
    `Tarix: ${when} (Bakı)`,
    'Müştəri 15 saniyəlik imtina müddətində sifarişi ləğv etməyib.',
    `Admin panel: https://vazedgame.vercel.app/#/admin?bolme=${game.adminTab}`,
  ].join('\n');
  const row = (k, v) => `<tr><td style="padding:4px 16px 4px 0;color:#7a6a55">${esc(k)}</td><td style="padding:4px 0"><b>${esc(v)}</b></td></tr>`;
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#1b1610">
<h2 style="margin:0 0 12px">Yeni ${esc(game.unit)} sifarişi #${esc(order.orderNo)}</h2>
<table style="border-collapse:collapse">${row(game.idLabel, order.pubgId)}${row('E-poçt', order.email)}${row('Mobil nömrə', order.phone)}</table>
<p style="margin:16px 0 4px">${lines.map(esc).join('<br>')}</p>
<p style="margin:4px 0 16px"><b>Cəmi: ${esc(order.totalUc)} ${esc(game.unit)}, ${esc(money(order.total))}</b></p>
<p style="color:#7a6a55;margin:0">${esc(when)} (Bakı). Müştəri 15 saniyəlik imtina müddətində sifarişi ləğv etməyib.</p>
</div>`;
  return { subject, text, html };
}

/** 'sent', 'failed', or 'off' when e-mail is not configured. Never throws. */
export async function sendUcOrderMail(order, game = topupGame()) {
  const config = mailConfig();
  if (!config) return 'off';
  const { subject, text, html } = ucOrderMail(order, game);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: config.from, to: [config.to], reply_to: order.email, subject, text, html }),
      signal: controller.signal,
    });
    if (resp.ok) return 'sent';
    console.error(`[uc] ${game.db} order #${order.orderNo}: e-mail not sent, status ${resp.status}`);
    return 'failed';
  } catch (err) {
    console.error(`[uc] ${game.db} order #${order.orderNo}: e-mail not sent,`, err && err.name);
    return 'failed';
  } finally {
    clearTimeout(timer);
  }
}
