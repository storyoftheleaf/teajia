import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import worker from '../src/index';
import { holdHostCreditSpend, readShopHostCredit, settleHostCredit, useHostCreditOnOrder } from '../src/hostCreditLedger';
import { restoreLegacyShipping } from './helpers/legacyShipping';
import { seedIdentity, signedToken, SqliteD1 } from './helpers/sqliteD1';

// Launch 5, the credit screens' worker reads: what checkout in one shop may
// offer (GET /api/me/tea-credit?store=), and the orders waiting on the owner's
// second look (GET /api/host-credit, second_look). The ask itself is
// POST /api/me/tea-credit/orders/:id/use; nothing about credit rides on the order.

let db: SqliteD1;
const secret = 'credit-checkout-test';
let token = 0;

beforeEach(() => {
  db = new SqliteD1('migrations');
  seedIdentity(db, { accountId: 'shop', userId: 'owner', bundles: ['sell'] });
  seedIdentity(db, { accountId: 'personal', userId: 'host' });
  db.sqlite.exec(`
    UPDATE accounts SET default_shipping_rate_per_kg = 0, default_shipping_rate_currency = 'USD' WHERE id = 'shop';
    INSERT OR REPLACE INTO exchange_rates (currency, rate_to_usd) VALUES ('USD', 1);
    INSERT INTO products (id, account_id, type, product_name, form, cost_amount, cost_currency,
      quantity_purchased, stock_grams) VALUES ('tea', 'shop', 'Red', 'Red tea', 'Loose', 20, 'USD', 300, 1000);
    INSERT INTO events (id, account_id, slug, title, event_date) VALUES ('event', 'shop', 'sit', 'Evening tea', '2026-11-01');
    INSERT INTO inquiries (id, account_id, name, email, items, converted_invoice_id)
      VALUES ('source', 'shop', 'Guest', 'guest@example.test', '[]', 'sale');
    INSERT INTO order_session_sources (inquiry_id, account_id, event_id, host_user_id) VALUES ('source', 'shop', 'event', 'host');
    INSERT INTO invoices (id, account_id, invoice_number, customer_name, status, payment_status)
      VALUES ('sale', 'shop', 'S1', 'Guest', 'Filled', 'paid');
    INSERT INTO invoice_line_items (id, account_id, invoice_id, product_id, quantity, price_at_sale)
      VALUES ('sold', 'shop', 'sale', 'tea', 50, 2);
  `);
});
afterEach(() => db.close());

function env(open = true) {
  return {
    DB: db as unknown as D1Database, JWT_SECRET: secret, HOST_CREDIT_OPEN: open ? 'true' : 'false',
    INQUIRY_LIMITER: { limit: async () => ({ success: true }) },
  };
}

async function call(path: string, init: { method?: string; body?: unknown; as?: string | null; open?: boolean } = {}) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (init.as === 'owner') headers['X-Teajia-Account'] = 'shop';
  if (init.as !== null) headers.Authorization = `Bearer ${await signedToken(secret, {
    sub: init.as ?? 'host', email: `${init.as ?? 'host'}@test.dev`, active_account_id: init.as === 'owner' ? 'shop' : 'personal',
  })}`;
  const tasks: Promise<unknown>[] = [];
  const response = await worker.fetch(new Request(`https://worker.test${path}`, {
    method: init.method ?? 'GET', headers, body: init.body === undefined ? undefined : JSON.stringify(init.body),
  }), env(init.open ?? true) as never, { waitUntil: (task: Promise<unknown>) => tasks.push(task) } as never);
  await Promise.all(tasks);
  return response;
}

function checkout(extra: Record<string, unknown>, as: string | null = 'host', open = true) {
  token += 1;
  return call('/api/inquiries', {
    method: 'POST', as, open,
    body: {
      source: 'website', store_slug: 'shop', tracking_token: `hostcreditcheckouttrackingtoken${String(token).padStart(10, '0')}`,
      ref_number: `CREDIT${token}`, customer_name: 'Host', customer_contact: 'host@example.com',
      customer_location: 'Ubud, Indonesia', currency: 'USD', total_estimate_usd: 14,
      items: [{ id: 'tea', name: 'Red tea', category: 'tea', storeSlug: 'shop', quantityGrams: 50,
        packGrams: 25, packs: 2, pricePerGram: 0.28, totalPrice: 14 }],
      ...extra,
    },
  });
}

const requests = () => db.sqlite.prepare('SELECT host_user_id, amount, status FROM host_credit_spend_requests ORDER BY rowid').all();

it('checkout reads what the host may use in that shop, and the use route holds it, worked out on the server', async () => {
  expect((await settleHostCredit(env(), 'sale')).earned).toBe(1);
  const before = await (await call('/api/me/tea-credit?store=shop')).json() as { store_available: number };
  expect(before.store_available).toBe(10);
  expect(((await (await call('/api/me/tea-credit?store=nowhere')).json()) as { store_available: number }).store_available).toBe(0);

  // The order carries nothing about credit; the ask is the route PR 544 added.
  const response = await checkout({ tea_credit_amount: 999 });
  const saved = await response.json() as Record<string, unknown> & { invoice_id: string };
  expect(response.status, JSON.stringify(saved)).toBe(201);
  expect(saved).not.toHaveProperty('tea_credit');
  expect(requests()).toEqual([]);
  const used = await call(`/api/me/tea-credit/orders/${saved.invoice_id}/use`, { method: 'POST', body: { amount: 999 } });
  expect(used.status).toBe(201);
  expect(requests()).toEqual([{ host_user_id: 'host', amount: 10, status: 'held' }]);

  const after = await (await call('/api/me/tea-credit?store=shop')).json() as {
    store_available: number; balances: Array<{ held: number; available: number }>;
  };
  expect(after.store_available).toBe(0);
  expect(after.balances[0]).toMatchObject({ held: 10, available: 0 });
  expect(db.sqlite.prepare("SELECT COUNT(*) AS n FROM host_credit_entries WHERE kind = 'spent'").get()).toEqual({ n: 0 });
});

it('signed out, the read is refused; a guest with no credit is offered nothing', async () => {
  await settleHostCredit(env(), 'sale');
  expect((await call('/api/me/tea-credit?store=shop', { as: null })).status).toBe(401);
  const owner = await (await call('/api/me/tea-credit?store=shop', { as: 'owner' })).json() as { store_available: number; balances: unknown[] };
  expect(owner).toMatchObject({ store_available: 0, balances: [] });
});

it('with the flag off, the reads answer 404 and nothing is held', async () => {
  await settleHostCredit(env(), 'sale');
  const saved = await (await checkout({}, 'host', false)).json() as { invoice_id: string };
  expect((await call(`/api/me/tea-credit/orders/${saved.invoice_id}/use`, { method: 'POST', open: false })).status).toBe(404);
  expect(requests()).toEqual([]);
  expect((await call('/api/me/tea-credit?store=shop', { open: false })).status).toBe(404);
  expect((await call('/api/host-credit', { as: 'owner', open: false })).status).toBe(404);
});

it('lists an order over the shop\'s ceiling as waiting on a second look', async () => {
  db.sqlite.exec("UPDATE accounts SET host_credit_order_ceiling_usd = 5 WHERE id = 'shop'");
  expect((await settleHostCredit(env(), 'sale')).awaiting_approval).toBe(true);
  const shop = await readShopHostCredit(env().DB, 'shop');
  expect(shop.second_look).toEqual([expect.objectContaining({
    invoice_id: 'sale', invoice_number: 'S1', host_user_id: 'host', event_title: 'Evening tea', credit_amount: 10, ceiling_usd: 5,
  })]);
  db.sqlite.exec("UPDATE accounts SET host_credit_order_ceiling_usd = NULL WHERE id = 'shop'");
  expect((await readShopHostCredit(env().DB, 'shop')).second_look).toEqual([]);
});

async function flagshipOrder() {
  expect((await settleHostCredit(env(), 'sale')).earned).toBe(1);
  db.sqlite.exec("UPDATE accounts SET slug='teajia-bali' WHERE id='shop'");
  const order = await checkout({
    store_slug: 'teajia-bali', customer_location: 'Austin, TX 78701, United States',
    delivery_address: '123 Test St', delivery_city: 'Austin', delivery_state: 'TX', delivery_country: 'US', us_shipping_postcode: '78701',
    items: [{ id: 'tea', name: 'Red tea', category: 'tea', storeSlug: 'teajia-bali', quantityGrams: 50, packGrams: 25, packs: 2, pricePerGram: 0.28, totalPrice: 14 }],
  });
  const saved = await order.json() as { invoice_id: string };
  expect(order.status, JSON.stringify(saved)).toBe(201);
  const id = saved.invoice_id;
  const use = () => call(`/api/me/tea-credit/orders/${id}/use`, { method: 'POST' });
  const hold = async () => {
    const response = await use();
    expect(response.status).toBe(201);
    return (await response.json() as { request: { id: string } }).request.id;
  };
  const orders = async () => (await (await call('/api/me/tea-credit')).json() as { orders: unknown[] }).orders;
  const edit = (body: unknown) => call(`/api/invoices/${id}`, { as: 'owner', method: 'PUT', body });
  const accept = async () => {
    expect((await edit({ shipping_cost_usd: 0 })).status).toBe(200);
    expect((await edit({ status: 'Pending', expected_shipping_quote_revision: 1, expected_order_total_usd: 14 })).status).toBe(200);
  };
  const approve = (request: string) => call(`/api/host-credit/spend-requests/${request}/approve`, { as: 'owner', method: 'POST' });
  return { id, use, hold, orders, edit, accept, approve };
}

it('offers Tea Credit only after the flagship confirms US shipping and accepts', async () => {
  const { id, use, hold, orders, edit, approve } = await flagshipOrder();
  expect(await orders()).toEqual([]);
  expect((await use()).status).toBe(404);
  expect((await edit({ shipping_cost_usd: 5 })).status).toBe(200);
  expect((await use()).status).toBe(404);
  expect(requests()).toEqual([]);
  expect((await edit({ status: 'Pending', expected_shipping_quote_revision: 1, expected_order_total_usd: 19 })).status).toBe(200);
  expect(await orders()).toContainEqual(expect.objectContaining({ invoice_id: id, may_use: 10 }));
  expect((await approve(await hold())).status).toBe(200);
  expect(db.sqlite.prepare("SELECT amount FROM host_credit_entries WHERE kind='spent'").all()).toEqual([{ amount: 10 }]);
});

it.each([
  ['expired deadline', "UPDATE invoices SET order_payment_deadline=datetime('now','-1 second') WHERE id=?"],
  ['expired stock', "UPDATE stock_holds SET expires_at=datetime('now','-1 second') WHERE invoice_id=?"],
  ['insufficient stock held', 'UPDATE stock_holds SET held_grams=49 WHERE invoice_id=?'],
  ['released stock', 'DELETE FROM stock_holds WHERE invoice_id=?'],
])('refuses both the offer and a new credit hold with %s', async (_reason, sql) => {
  const { id, use, orders, accept } = await flagshipOrder();
  await accept();
  db.sqlite.prepare(sql).run(id);
  expect(await orders()).toEqual([]);
  expect((await use()).status).toBe(404);
  expect(await holdHostCreditSpend(env(), { accountId: 'shop', hostUserId: 'host', invoiceId: id, amount: 1 }))
    .toEqual({ error: 'not_covered' });
  expect(requests()).toEqual([]);
});

it('releases credit on expiration even if the host only retries the original request', async () => {
  const { id, accept, approve } = await flagshipOrder();
  await accept();
  const use = () => useHostCreditOnOrder(env(), { hostUserId: 'host', invoiceId: id, requestKey: 'first-use' });
  const held = await use();
  if ('error' in held) throw new Error(held.error);
  db.sqlite.prepare("UPDATE invoices SET order_payment_deadline=datetime('now','-1 second') WHERE id=?").run(id);
  expect(await use()).toMatchObject({ id: held.id, replayed: true, status: 'declined' });
  expect((await approve(held.id)).status).toBe(409);
  const credit = await (await call('/api/me/tea-credit?store=teajia-bali')).json();
  expect(credit).toMatchObject({ store_available: 10, balances: [{ spent: 0, held: 0 }], orders: [] });
});

it('reopening an accepted request releases its credit even though the original deadline remains', async () => {
  const { use, hold, orders, edit, accept, approve } = await flagshipOrder();
  await accept();
  const requestId = await hold();
  expect((await edit({ status: 'Draft' })).status).toBe(200);
  expect(requests()).toEqual([{ host_user_id: 'host', amount: 10, status: 'declined' }]);
  expect(await orders()).toEqual([]);
  expect((await use()).status).toBe(404);
  expect((await approve(requestId)).status).toBe(409);
});

it.each([
  ['stock is released', 'DELETE FROM stock_holds WHERE invoice_id=?'],
  ['the deadline passes', "UPDATE invoices SET order_payment_deadline=datetime('now','-1 second') WHERE id=?"],
])('checks the reservation inside the spend write if %s during approval', async (_reason, sql) => {
  const { id, hold, accept, approve } = await flagshipOrder();
  await accept();
  const requestId = await hold();
  // Release after the preliminary read, just before preparing the guarded spend.
  const prepare = db.prepare.bind(db);
  const race = vi.spyOn(db, 'prepare').mockImplementation(statement => {
    if (statement.includes('INSERT INTO host_credit_entries')) db.sqlite.prepare(sql).run(id);
    return prepare(statement);
  });
  const decision = await approve(requestId);
  race.mockRestore();
  expect(decision.status).toBe(409);
  expect(await decision.json()).toMatchObject({ code: 'host_credit_order_changed' });
  expect(requests()).toEqual([{ host_user_id: 'host', amount: 10, status: 'declined' }]);
  expect(db.sqlite.prepare("SELECT amount FROM host_credit_entries WHERE kind='spent'").all()).toEqual([]);
});

it('still accepts credit against a valid reservation for an older tea-first order', async () => {
  const { id, hold, accept, approve } = await flagshipOrder();
  await accept();
  restoreLegacyShipping(db, id);
  expect((await approve(await hold())).status).toBe(200);
});
