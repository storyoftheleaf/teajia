// What sold through Teajia, and the share of it the seller owes.
//
// The seller's shop tells us itself, once they add three alerts in it: a tea
// changed or sold, an order was paid, an order was refunded. Each is signed
// with a key only that shop has. An order that did not come from here is not kept, and who bought is
// never read. Without the alerts the seller's own orders still say "Sold
// through: Teajia", so the two can count by eye.

import { ID_LIST, idList } from '../idList';
import { formatInvoiceNumber } from '../invoiceDomain';
import { lookupRateToUsd } from '../productPricing';
import { decryptSecret } from '../secretSeal';
import { shopCurrency, syncSeller, type SellerEnv, type SellerRow } from './sellers';
import { paidOrder, productOf, refundOf, SellerShopError, signedByShop, type PaidOrder, type ShopRefund } from './shopify';

const cents = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
/** Months close by the owner's own calendar, Bali's. */
const MONTH = (column: string) => `strftime('%Y-%m', ${column}, '+8 hours')`;

/** The share of everything sold up to a month's end, less refunds and what is already on an invoice that stands. */
const owedUpTo = (month: string | null) => {
  const until = (column: string) => month ? ` AND ${MONTH(column)} <= ${month}` : '';
  return `COALESCE((SELECT SUM(tea_total * rate_percent / 100) FROM seller_sales WHERE account_id = s.account_id${until('ordered_at')}), 0)
        - COALESCE((SELECT SUM(r.tea_total * x.rate_percent / 100) FROM seller_refunds r JOIN seller_sales x ON x.id = r.sale_id
            WHERE r.account_id = s.account_id${until('r.refunded_at')}), 0)
        - COALESCE((SELECT SUM(m.owed) FROM seller_months m JOIN invoices i ON i.id = m.invoice_id AND i.status <> 'Void' WHERE m.account_id = s.account_id), 0)`;
};

/**
 * One alert from a seller's shop. Answers the status to give back; anything but
 * 200 makes the shop send it again. `tea` is one whose sizes, prices or stock
 * moved there. The alert only says which: its own numbers are not used, so a
 * late or repeated one can never put back an old price (rereadTea).
 */
export async function hearShop(env: SellerEnv, input: { key: string; topic: string | null; signature: string | null; body: string }): Promise<{ status: 200 | 401 | 404; tea?: { accountId: string; outsideId: string } }> {
  const seller = await env.DB.prepare('SELECT account_id, webhook_secret_encrypted, rate_agreed, last_synced_at FROM sellers WHERE webhook_key = ?').bind(input.key)
    .first<Pick<SellerRow, 'account_id' | 'webhook_secret_encrypted' | 'rate_agreed' | 'last_synced_at'>>();
  if (!seller) return { status: 404 };
  if (!seller.webhook_secret_encrypted
    || !await signedByShop(input.body, input.signature, await decryptSecret(seller.webhook_secret_encrypted, env))) return { status: 401 };
  let message: unknown = null;
  try { message = JSON.parse(input.body); } catch { /* A signed message that says nothing is heard and dropped. */ }
  const order = input.topic === 'orders/paid' ? paidOrder(message) : null;
  const refund = input.topic === 'refunds/create' ? refundOf(message) : null;
  if (order) await recordSale(env.DB, seller.account_id, seller.rate_agreed ?? 0, order);
  if (refund) await recordRefund(env.DB, seller.account_id, refund);
  const outsideId = input.topic?.startsWith('products/') && seller.last_synced_at ? productOf(message) : null;
  // One change to a whole shop is an alert for every tea in it, so the hour is enough here.
  await env.DB.prepare(`UPDATE sellers SET last_heard_at = datetime('now') WHERE account_id = ? AND (last_heard_at IS NULL OR last_heard_at < datetime('now', '-1 hour'))`).bind(seller.account_id).run();
  return { status: 200, ...(outsideId ? { tea: { accountId: seller.account_id, outsideId } } : {}) };
}

/** The tea an alert named, read again from the shop's public side, which can be a moment behind the alert. A reading that fails is made up for by the daily one. */
export async function rereadTea(env: SellerEnv, tea: { accountId: string; outsideId: string }): Promise<void> {
  await new Promise(done => setTimeout(done, 2000));
  try { await syncSeller(env, tea.accountId, {}, Infinity, fetch, tea.outsideId); }
  catch (error) { console.error('A tea could not be read again', { accountId: tea.accountId, code: error instanceof SellerShopError ? error.code : 'failed' }); }
}

async function recordSale(db: D1Database, accountId: string, rate: number, order: PaidOrder): Promise<void> {
  const handoff = await db.prepare(
    `SELECT h.id, h.user_id, h.keep_in_chest, h.lines_json, a.name AS seller FROM seller_handoffs h JOIN accounts a ON a.id = h.account_id
      WHERE h.id = ? AND h.account_id = ? AND NOT EXISTS (SELECT 1 FROM seller_sales WHERE handoff_id = h.id OR (account_id = h.account_id AND outside_order_id = ?))`,
  ).bind(order.handoffId, accountId, order.outsideId).first<{ id: string; user_id: string | null; keep_in_chest: number; lines_json: string; seller: string }>();
  if (!handoff) return;
  const writes = [db.prepare(
    `INSERT INTO seller_sales (id, account_id, handoff_id, outside_order_id, order_number, ordered_at, currency, tea_total, shop_total, rate_percent, lines_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`,
  ).bind(crypto.randomUUID(), accountId, handoff.id, order.outsideId, order.number, order.orderedAt, order.currency, order.teaTotal, order.shopTotal, rate,
    JSON.stringify(order.lines.map(({ name, quantity }) => ({ name, quantity }))))];
  if (handoff.user_id && handoff.keep_in_chest) {
    const packs = JSON.parse(handoff.lines_json) as Array<{ outside_id: string; product_id: string; grams: number; price_amount: number; price_currency: string }>;
    const { results } = await db.prepare(`SELECT id, COALESCE(given_name, product_name) AS name, type, year, origin_region, origin_country, image_url FROM products WHERE id IN ${ID_LIST}`)
      .bind(idList(packs.map(pack => pack.product_id))).all<Record<string, any>>();
    const teas = new Map(results.map(tea => [tea.id as string, tea]));
    packs.forEach((pack, index) => {
      const tea = teas.get(pack.product_id);
      // What was paid for, which the buyer may have changed at the checkout.
      const bought = order.lines.filter(line => line.outsideId === pack.outside_id).reduce((sum, line) => sum + line.quantity, 0);
      if (!tea || !bought) return;
      writes.push(db.prepare(
        `INSERT INTO personal_cellar_items (id, owner_user_id, name, type, year, origin, grams, image_url, chest_cost_amount, chest_cost_currency, source_kind, source_from_name, linked_product_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'bought', ?, ?) ON CONFLICT DO NOTHING`,
      ).bind(`cellar_${handoff.id}_${index}`, handoff.user_id, tea.name, tea.type, /^\d{4}$/.test(String(tea.year ?? '')) ? Number(tea.year) : null,
        [tea.origin_region, tea.origin_country].filter(Boolean).join(', ') || null, pack.grams * bought, tea.image_url,
        cents(pack.price_amount * bought), pack.price_currency, handoff.seller, pack.product_id));
    });
  }
  await db.batch(writes);
}

async function recordRefund(db: D1Database, accountId: string, refund: ShopRefund): Promise<void> {
  const sale = await db.prepare('SELECT id, tea_total, shop_total FROM seller_sales WHERE account_id = ? AND outside_order_id = ?')
    .bind(accountId, refund.orderId).first<{ id: string; tea_total: number; shop_total: number }>();
  // A refund of an order that never came through here.
  if (!sale || sale.shop_total <= 0) return;
  // The shop counts the refund with tax where its prices include it, so take the same share of the teas.
  const amount = cents(Math.min(refund.shopTotal, sale.shop_total) * sale.tea_total / sale.shop_total);
  await db.prepare(`INSERT INTO seller_refunds (account_id, outside_refund_id, sale_id, tea_total, refunded_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`)
    .bind(accountId, refund.outsideId, sale.id, amount, refund.refundedAt).run();
}

export interface SaleLine { order_number: string; ordered_at: string; month: string; teas: Array<{ name: string; quantity: number }>; tea_total: number; refunded: number; rate_percent: number; share: number }
export interface MonthLine { month: string; owed: number; invoice_number: string; paid: boolean }

/** Every order, every invoice, and the one number both people care about: what is owed and not yet invoiced. */
export async function salesOf(db: D1Database, seller: SellerRow) {
  const [sales, months, owed] = await db.batch([
    db.prepare(`SELECT s.order_number, s.ordered_at, ${MONTH('s.ordered_at')} AS month, s.lines_json, s.tea_total, s.rate_percent,
        MIN(s.tea_total, COALESCE((SELECT SUM(r.tea_total) FROM seller_refunds r WHERE r.sale_id = s.id), 0)) AS refunded
      FROM seller_sales s WHERE s.account_id = ? ORDER BY s.ordered_at DESC LIMIT 1000`).bind(seller.account_id),
    db.prepare(`SELECT m.month, m.owed, i.invoice_number, i.payment_status = 'paid' AS paid FROM seller_months m JOIN invoices i ON i.id = m.invoice_id
      WHERE m.account_id = ? AND i.status <> 'Void' ORDER BY m.month DESC`).bind(seller.account_id),
    db.prepare(`SELECT ${owedUpTo(null)} AS owed FROM sellers s WHERE s.account_id = ?`).bind(seller.account_id),
  ]) as [D1Result<Record<string, any>>, D1Result<Record<string, any>>, D1Result<{ owed: number }>];
  const lines: SaleLine[] = sales.results.map(({ lines_json, ...sale }) => ({
    ...sale, teas: JSON.parse(lines_json), share: cents((sale.tea_total - sale.refunded) * sale.rate_percent / 100),
  }) as SaleLine);
  const invoices = months.results.map(row => ({ ...row, paid: row.paid === 1 }) as MonthLine);
  return {
    currency: seller.currency, orders: lines, invoices,
    not_invoiced: cents(owed.results[0]?.owed ?? 0),
  };
}

/**
 * When a month has closed, one Draft invoice for what each seller owes, in the
 * owner's own shop. It counts everything up to that month's end less what was
 * invoiced before, so a late refund simply lowers the next one. Nothing is
 * sent: the owner looks at the Draft and passes it on.
 */
export async function closeSellerMonths(env: SellerEnv, now = new Date()): Promise<void> {
  const { DB: db } = env;
  const { month } = (await db.prepare(`SELECT strftime('%Y-%m', ?, '+8 hours', 'start of month', '-1 day') AS month`).bind(now.toISOString()).first<{ month: string }>())!;
  const { results } = await db.prepare(
    `SELECT s.account_id, a.name, s.currency,
        ${owedUpTo('?1')} AS owed
      FROM sellers s JOIN accounts a ON a.id = s.account_id
      WHERE NOT EXISTS (SELECT 1 FROM seller_months WHERE account_id = s.account_id AND month >= ?1)`,
  ).bind(month).all<{ account_id: string; name: string; currency: string | null; owed: number }>();
  const due = results.filter(row => cents(row.owed) > 0);
  if (!due.length) return;
  const owner = await db.prepare(`SELECT a.id, (SELECT u.id FROM users u JOIN account_members m ON m.user_id = u.id
      WHERE m.account_id = a.id AND m.status = 'active' AND u.platform_role = 'platform_owner' LIMIT 1) AS user_id
    FROM accounts a WHERE a.is_platform_owner = 1 AND a.status = 'active' LIMIT 1`).first<{ id: string; user_id: string | null }>();
  if (!owner) return;
  const rates = new Map((await db.prepare('SELECT currency, rate_to_usd FROM exchange_rates').all<{ currency: string; rate_to_usd: number }>())
    .results.map(row => [row.currency, row.rate_to_usd]));
  const said = new Date(`${month}-15T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  for (const row of due) {
    const currency = shopCurrency(row as unknown as SellerRow);
    const rate = lookupRateToUsd(rates, currency);
    // With no rate today it waits for the next hour, never priced as dollars.
    if (!rate) continue;
    const owed = cents(row.owed);
    const invoiceId = crypto.randomUUID();
    const counted = await db.prepare('UPDATE accounts SET invoice_seq = invoice_seq + 1 WHERE id = ? RETURNING invoice_seq, invoice_prefix')
      .bind(owner.id).first<{ invoice_seq: number; invoice_prefix: string | null }>();
    try {
      await db.batch([
        db.prepare(`INSERT INTO invoices (id, account_id, invoice_number, customer_name, display_currency, shipping_cost_usd, status, inventory_deducted, payment_status, sold_by_user_id)
          VALUES (?, ?, ?, ?, ?, 0, 'Draft', 0, 'unpaid', ?)`)
          .bind(invoiceId, owner.id, formatInvoiceNumber(counted?.invoice_prefix ?? null, counted?.invoice_seq ?? 1), row.name, currency, owner.user_id),
        db.prepare(`INSERT INTO invoice_line_items (id, account_id, invoice_id, custom_name, quantity, price_at_sale, quantity_unit) VALUES (?, ?, ?, ?, 1, ?, 'unit')`)
          .bind(crypto.randomUUID(), owner.id, invoiceId, `Teajia\u2019s share of teas sold to the end of ${said}`, owed / rate),
        // Last, so a month another tick already closed takes the invoice back with it.
        db.prepare('INSERT INTO seller_months (account_id, month, currency, owed, invoice_id) VALUES (?, ?, ?, ?, ?)').bind(row.account_id, month, currency, owed, invoiceId),
      ]);
    } catch (error) {
      console.error('A seller month could not be closed', { accountId: row.account_id, month, reason: error instanceof Error ? error.message.slice(0, 80) : 'failed' });
    }
  }
}
