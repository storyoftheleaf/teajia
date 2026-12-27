import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from '../src/index';
import { SqliteD1, seedIdentity, signedToken } from './helpers/sqliteD1';
import { baliPriceIdr } from '../../src/lib/baliOrder';

const token = 'baliSettlementSamplePrivateToken000001';
const cart = {
  source: 'website', store_slug: 'teajia-bali', tracking_token: token, ref_number: 'TJ-SAMPLE-SETTLEMENT',
  customer_name: 'Sample buyer', customer_contact: 'buyer@example.test', customer_location: 'Bali, Indonesia',
  delivery_address: 'Example lane, Ubud', bali_method: 'gosend', currency: 'IDR', total_estimate_usd: 14,
  expected_subtotal_idr: 225000,
  items: [{ id: 'tea', name: 'Red tea', category: 'tea', storeSlug: 'teajia-bali', quantityGrams: 50,
    packGrams: 25, packs: 2, pricePerGram: 0.2, totalPrice: 14 }],
};

const open: SqliteD1[] = [];
afterEach(() => {
  open.splice(0).forEach(db => db.close());
  vi.unstubAllGlobals();
});

function shop(ownerColumn: boolean) {
  vi.stubGlobal('fetch', vi.fn(() => { throw new Error('Unexpected external request'); }));
  const db = new SqliteD1();
  open.push(db);
  for (const role of ['owner', 'staff'] as const) {
    seedIdentity(db, { accountId: 'shop', accountSlug: 'teajia-bali', userId: role, role, bundles: ['sell'] });
  }
  seedIdentity(db, { accountId: 'other', userId: 'buyer', role: 'viewer' });
  db.sqlite.prepare(`UPDATE accounts SET owner_user_id=?, default_shipping_rate_per_kg=0,
    default_shipping_rate_currency='USD' WHERE id='shop'`).run(ownerColumn ? 'owner' : null);
  db.sqlite.exec(`
    INSERT OR REPLACE INTO exchange_rates(currency, rate_to_usd) VALUES ('USD',1),('IDR',16010);
    INSERT INTO products(id,account_id,type,product_name,form,cost_amount,cost_currency,quantity_purchased,
      stock_grams,stock_known_at,shipping_rate_per_kg,markup_multiplier)
      VALUES ('tea','shop','Red','Red tea','Loose',20,'USD',300,1000,datetime('now'),NULL,NULL);
    INSERT INTO contributors(id,account_id,user_id,display_name,is_published,links)
      VALUES ('store-page','shop','owner','Shop owner',1,'[]'), ('staff-page','shop','staff','Staff member',1,'[]');
    INSERT INTO payment_methods(id,contributor_id,method_type,label,recipient_name,account_identifier,is_published)
      VALUES ('shop-bank','store-page','bank_transfer','Bank IDR','Shop','SHOP-ONLY',1),
             ('staff-bank','staff-page','bank_transfer','Bank IDR','Staff','STAFF-ONLY',1);`);
  const env = { DB: db, JWT_SECRET: 'test', INQUIRY_LIMITER: { limit: async () => ({ success: true }) } };
  async function call(path: string, body?: object, role?: 'owner' | 'staff' | 'buyer') {
    const headers = new Headers({ 'Content-Type': 'application/json' });
    if (role) {
      const accountId = role === 'buyer' ? 'other' : 'shop';
      const auth = await signedToken('test', { sub: role, email: role + '@test.dev', active_account_id: accountId });
      headers.set('Authorization', 'Bearer ' + auth);
      headers.set('X-Teajia-Account', accountId);
    }
    const result = await worker.fetch(new Request('https://shop.test/api/' + path, {
      method: !body ? 'GET' : role ? 'PUT' : 'POST', headers, body: JSON.stringify(body),
    }), env as never, {} as never);
    return { status: result.status, body: await result.json() as any };
  }
  async function submit() {
    const saved = await call('inquiries', cart);
    expect(saved, JSON.stringify(saved.body)).toMatchObject({ status: 201 });
    const path = 'invoices/' + saved.body.invoice_id;
    const subtotal = saved.body.bali.subtotal_idr as number;
    const quote = (role: 'owner' | 'staff', fare: number, revision = 0) => call(path, {
      bali_action: 'quote', expected_shipping_quote_revision: revision,
      bali_fare_idr: fare, expected_total_idr: subtotal + fare,
    }, role);
    const reopen = () => call(path, { bali_action: 'retry', expected_shipping_quote_revision: 1 }, 'owner');
    return { quote, reopen, subtotal };
  }
  async function payPage() {
    const tracked = await call('inquiries/' + token);
    const url = new URL(tracked.body.payment.pay_url);
    url.searchParams.set('with', 'payment');
    const path = 'public' + url.pathname + '-access' + url.search;
    return { path, ...await call(path) };
  }
  return { db, call, submit, payPage };
}

describe('Bali checkout price and recipient', () => {
  it.each([true, false])('routes shop tea to its owner when Sell staff quote it (owner column set = %s)', async ownerColumn => {
    const { submit, payPage } = shop(ownerColumn);
    const { quote, subtotal } = await submit();
    expect((await quote('staff', 40000)).status).toBe(200);
    const page = await payPage();
    expect(page.body.payment).toMatchObject({
      contributor: { id: 'store-page' },
      context: { currency: 'IDR', amount: String(subtotal + 40000) },
      payment_methods: [{ account_identifier: 'SHOP-ONLY' }],
    });
  });

  it('never reactivates the previous payee’s link after stock ownership changes between quotes', async () => {
    const { db, call, submit, payPage } = shop(true);
    const { quote, reopen, subtotal } = await submit();
    expect((await quote('owner', 40000)).status).toBe(200);
    const first = await payPage();
    expect(first.body.payment.payment_methods).toMatchObject([{ account_identifier: 'SHOP-ONLY' }]);
    // Opening an invoice while signed in permanently approves the buyer for this contributor.
    const approved = await call(first.path, undefined, 'buyer');
    expect(approved.body.viewer.signed_in).toBe(true);
    expect(approved.body.access).toBe('open');
    db.sqlite.exec(`UPDATE invoices SET order_payment_deadline='2020-01-01T00:00:00Z';
      UPDATE stock_holds SET expires_at='2020-01-01T00:00:00Z';`);
    expect((await call(first.path)).status).toBe(409);
    expect((await reopen()).status).toBe(200);
    db.sqlite.exec("UPDATE products SET owner_user_id='staff' WHERE id='tea'");
    const replacement = await quote('owner', 45000, 2);
    const previous = await call(first.path);
    expect.soft(previous.body.payment?.payment_methods ?? []).toEqual([]);
    const returning = await call(first.path, undefined, 'buyer');
    expect.soft(returning.body.payment?.payment_methods ?? []).toEqual([]);
    // An explicit refusal is safe too. Only an accepted quote must open a new payment page.
    if (replacement.status === 409) return;
    expect(replacement.status).toBe(200);
    const next = await payPage();
    expect(next.body).toMatchObject({
      access: 'open',
      payment: { context: { amount: String(subtotal + 45000), currency: 'IDR' },
        payment_methods: [{ account_identifier: 'STAFF-ONLY' }] },
    });
  });

  it('requires review of a changed cart subtotal before saving, and honours a saved request on replay', async () => {
    const { db, call } = shop(true);
    const count = (table: 'inquiries' | 'invoices' | 'stock_holds') =>
      db.sqlite.prepare('SELECT count(*) AS n FROM ' + table).get()?.n;
    expect(cart.expected_subtotal_idr).toBe(baliPriceIdr(cart.items[0].totalPrice, 16010));
    db.sqlite.exec("UPDATE exchange_rates SET rate_to_usd=16200 WHERE currency='IDR'");
    expect(await call('inquiries', cart)).toMatchObject({ status: 409, body: { code: 'bali_price_changed' } });
    expect(count('inquiries')).toBe(0);
    expect(count('invoices')).toBe(0);
    expect(count('stock_holds')).toBe(0);

    // A reviewed retry can use the original tracking token because the refusal wrote no order.
    const reviewed = { ...cart, expected_subtotal_idr: baliPriceIdr(cart.items[0].totalPrice, 16200) };
    const saved = await call('inquiries', reviewed);
    expect(saved).toMatchObject({ status: 201, body: {
      bali: { state: 'requested', rate: 16200, subtotal_idr: 227000, total_idr: null },
    } });

    // A lost response is different. The original request already exists and owns this rate.
    db.sqlite.exec("UPDATE exchange_rates SET rate_to_usd=16300 WHERE currency='IDR'");
    const replay = await call('inquiries', reviewed);
    expect(replay.body).toMatchObject({ idempotent: true, invoice_id: saved.body.invoice_id, bali: saved.body.bali });
    expect(count('inquiries')).toBe(1);
    expect(count('invoices')).toBe(1);
    expect(count('stock_holds')).toBe(0);
  });

  it('keeps the submitted two-pack line price across rate changes, expiry and reacceptance', async () => {
    const { db, submit, payPage } = shop(true);
    const { quote, reopen, subtotal } = await submit();
    expect(subtotal).toBe(baliPriceIdr(cart.items[0].totalPrice, 16010));
    db.sqlite.exec("UPDATE exchange_rates SET rate_to_usd=16200 WHERE currency='IDR'");
    expect((await quote('owner', 40000)).status).toBe(200);
    expect((await payPage()).body.payment.context.amount).toBe(String(subtotal + 40000));
    db.sqlite.exec(`UPDATE invoices SET order_payment_deadline='2020-01-01T00:00:00Z';
      UPDATE stock_holds SET expires_at='2020-01-01T00:00:00Z';
      UPDATE exchange_rates SET rate_to_usd=16300 WHERE currency='IDR';`);
    expect((await reopen()).status).toBe(200);
    expect((await quote('owner', 45000, 2)).status).toBe(200);
    expect((await payPage()).body.payment.context.amount).toBe(String(subtotal + 45000));
  });
});
