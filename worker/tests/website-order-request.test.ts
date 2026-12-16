import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from '../src/index';
import { inquiryPhone, quoteInquiryLine } from '../src/inquiryDomain';
import { SqliteD1, seedIdentity, signedToken } from './helpers/sqliteD1';

const TOKEN = 'privatewebsiteordertoken00000000000001';
const SECRET = 'website-test-secret';
const databases: SqliteD1[] = [];
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  databases.splice(0).forEach(db => db.close());
});

function seed(payable = true) {
  const db = new SqliteD1();
  databases.push(db);
  seedIdentity(db, { userId: 'owner', accountId: 'shop', bundles: ['sell'] });
  db.sqlite.exec(`
    UPDATE accounts SET default_shipping_rate_per_kg = 0, default_shipping_rate_currency = 'USD' WHERE id = 'shop';
    INSERT OR REPLACE INTO exchange_rates (currency, rate_to_usd) VALUES ('USD', 1);
    INSERT INTO products (id, account_id, type, product_name, form, cost_amount, cost_currency, quantity_purchased, stock_grams)
    VALUES ('tea', 'shop', 'Red', 'Red tea', 'Loose', 20, 'USD', 300, 1000);
  `);
  if (payable) db.sqlite.exec(`
    INSERT INTO contributors (id, account_id, user_id, display_name, is_published)
    VALUES ('recipient', 'shop', 'owner', 'Tea house', 1);
    INSERT INTO payment_methods (id, contributor_id, method_type, label, recipient_name, position, is_published)
    VALUES ('method', 'recipient', 'bank_transfer', 'Bank', 'Tea house', 0, 1);
  `);
  return db;
}

function payload(overrides: Record<string, unknown> = {}) {
  return {
    source: 'website', store_slug: 'shop', tracking_token: TOKEN, ref_number: 'TJ-WEBSITE',
    customer_name: 'Guest', customer_contact: 'guest@example.com', customer_location: 'Ubud, Indonesia',
    currency: 'USD', total_estimate_usd: 14,
    items: [{ id: 'tea', name: 'Red tea', category: 'tea', storeSlug: 'shop', quantityGrams: 50, packGrams: 25, packs: 2, pricePerGram: 0.2, totalPrice: 14 }],
    ...overrides,
  };
}

function create(db: SqliteD1, body = payload(), mail = false) {
  return worker.fetch(new Request('https://app.test/api/inquiries', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  }), {
    DB: db, JWT_SECRET: SECRET, INQUIRY_LIMITER: { limit: async () => ({ success: true }) },
    ...(mail ? { SENDER_EMAIL: 'store@example.com', RESEND_API_KEY: 'test-key' } : {}),
  } as never, {} as never);
}

async function admin(db: SqliteD1, path: string, method = 'GET', body?: unknown) {
  const token = await signedToken(SECRET, { sub: 'owner', email: 'owner@test.dev', active_account_id: 'shop', role: 'owner' });
  return worker.fetch(new Request(`https://app.test${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'X-Teajia-Account': 'shop', 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  }), { DB: db, JWT_SECRET: SECRET } as never, {} as never);
}

function convert(db: SqliteD1, id: string) {
  return admin(db, `/api/inquiries/${id}/convert`, 'POST');
}

async function trackedOrder(db: SqliteD1) {
  const response = await worker.fetch(new Request(`https://app.test/api/inquiries/${TOKEN}`),
    { DB: db, JWT_SECRET: SECRET } as never, {} as never);
  expect(response.status).toBe(200);
  return response.json() as Promise<any>;
}

describe('website order requests', () => {
  it('saves a contact-free WhatsApp handoff as one pending request and draft invoice without a send', async () => {
    const db = seed();
    db.sqlite.exec("UPDATE accounts SET whatsapp_number='6281339712339' WHERE id='shop'");
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const body = payload({ customer_contact: '', whatsapp_handoff: true, total_estimate_usd: 0 });
    const response = await create(db, body);
    expect(response.status).toBe(201);
    const saved = await response.json() as any;
    expect(saved).toMatchObject({ success: true, invoice_id: expect.any(String), invoice_number: expect.any(String), tracking_token: TOKEN });
    const inquiry = db.sqlite.prepare('SELECT account_id, email, phone, status, message, converted_invoice_id FROM inquiries').get() as any;
    expect(inquiry).toMatchObject({ account_id: 'shop', email: '', phone: null, status: 'new', converted_invoice_id: saved.invoice_id });
    expect(inquiry.message).toContain('Customer will start the WhatsApp chat; not yet contacted.');
    const invoice = db.sqlite.prepare('SELECT account_id, status, customer_whatsapp, inventory_deducted, notes FROM invoices').get() as any;
    expect(invoice).toMatchObject({ account_id: 'shop', status: 'Draft', customer_whatsapp: null, inventory_deducted: 0 });
    expect(invoice.notes).toContain('Customer will start the WhatsApp chat; not yet contacted.');
    expect(invoice.notes).not.toContain('Reply to:');
    expect(db.sqlite.prepare('SELECT quantity, price_at_sale FROM invoice_line_items').get()).toEqual({ quantity: 50, price_at_sale: 0.28 });
    const replay = await create(db, body);
    expect(replay.status).toBe(200);
    expect(await replay.json()).toMatchObject({ idempotent: true, id: saved.id, invoice_id: saved.invoice_id });
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM inquiries').get()).toEqual({ n: 1 });
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM invoices').get()).toEqual({ n: 1 });
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM invoice_line_items').get()).toEqual({ n: 1 });
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM order_whatsapp_outbox').get()).toEqual({ n: 0 });
    expect(fetch).not.toHaveBeenCalled();
    expect((await trackedOrder(db)).order).toMatchObject({ invoice_id: saved.invoice_id, notification_status: null });
  });

  it('emails the store about the pending chat without inventing a customer recipient', async () => {
    const db = seed();
    db.sqlite.exec("UPDATE accounts SET whatsapp_number='+6281339712339', contact_email='owner@shop.test' WHERE id='shop'");
    const fetch = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetch);
    const response = await create(db, payload({ customer_contact: '', whatsapp_handoff: true }), true);
    expect(response.status).toBe(201);
    expect(fetch).toHaveBeenCalledTimes(1);
    const sent = JSON.parse(String((fetch.mock.calls[0] as any)[1].body));
    expect(sent.to).toBe('owner@shop.test');
    expect(sent.html).toContain('Customer will start the WhatsApp chat; not yet contacted.');
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM order_whatsapp_outbox').get()).toEqual({ n: 0 });
  });

  it('requires explicit website handoff to omit contact and rejects handoff mixed with automated consent', async () => {
    const db = seed();
    db.sqlite.exec("UPDATE accounts SET whatsapp_number='+6281339712339' WHERE id='shop'");
    for (const fields of [
      {}, { whatsapp_handoff: false }, { whatsapp_handoff: 'true' }, { whatsapp_handoff: 1 }, { whatsapp_handoff: null },
      { whatsapp_handoff: true, source: 'cart' }, { whatsapp_handoff: true, source: 'whatsapp' },
      { whatsapp_handoff: true, source: 'consult', vision: 'Tea please' },
      { whatsapp_handoff: true, whatsapp_confirmation_consent: true, customer_contact: '+628123456789' },
      { whatsapp_handoff: true, whatsapp_confirmation_consent: 'false' },
      { whatsapp_handoff: true, customer_contact: 'not a contact' },
      { whatsapp_handoff: true, customer_name: '' },
    ]) {
      expect((await create(db, payload({ customer_contact: '', ...fields }))).status).toBe(400);
    }
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM inquiries').get()).toEqual({ n: 0 });
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM invoices').get()).toEqual({ n: 0 });
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM order_whatsapp_outbox').get()).toEqual({ n: 0 });
  });

  it('requires the selected store to have a valid WhatsApp number before saving a handoff', async () => {
    const db = seed();
    seedIdentity(db, { userId: 'other-owner', accountId: 'other-shop', bundles: ['sell'] });
    db.sqlite.exec("UPDATE accounts SET whatsapp_number='+6281339712339' WHERE id='other-shop'");
    for (const number of [null, '', '123', '08123456789', 'call 6281339712339', '+1234567890123456']) {
      db.sqlite.prepare('UPDATE accounts SET whatsapp_number=? WHERE id=?').run(number, 'shop');
      const response = await create(db, payload({ customer_contact: '', whatsapp_handoff: true }));
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ error: expect.stringContaining('valid WhatsApp number') });
    }
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM inquiries').get()).toEqual({ n: 0 });
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM invoices').get()).toEqual({ n: 0 });
    db.sqlite.exec("UPDATE accounts SET whatsapp_number='+62 813-3971-2339' WHERE id='shop'");
    expect((await create(db, payload({ customer_contact: '', whatsapp_handoff: true }))).status).toBe(201);
  });

  it('keeps handoff retries scoped to the original request and store', async () => {
    const db = seed();
    db.sqlite.exec("UPDATE accounts SET whatsapp_number='+6281339712339' WHERE id='shop'");
    const body = payload({ customer_contact: '', whatsapp_handoff: true });
    expect((await create(db, body)).status).toBe(201);
    expect((await create(db, { ...body, notes: 'Changed request' })).status).toBe(409);
    seedIdentity(db, { userId: 'other-owner', accountId: 'other-shop', bundles: ['sell'] });
    db.sqlite.exec("UPDATE accounts SET whatsapp_number='+6281111111111' WHERE id='other-shop'");
    expect((await create(db, { ...body, store_slug: 'other-shop', items: [{ ...body.items[0], storeSlug: 'other-shop' }] })).status).toBe(409);
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM invoices').get()).toEqual({ n: 1 });
  });

  it('returns only the saved order store’s public WhatsApp contact on the private tracking page', async () => {
    const db = seed();
    seedIdentity(db, { userId: 'other-owner', accountId: 'other-shop', bundles: ['sell'] });
    db.sqlite.exec(`
      UPDATE accounts SET whatsapp_number='+6281339712339' WHERE id='shop';
      UPDATE accounts SET whatsapp_number='+6281111111111' WHERE id='other-shop';
    `);
    expect((await create(db)).status).toBe(201);
    const response = await worker.fetch(new Request(`https://app.test/api/inquiries/${TOKEN}`, {
      headers: { 'X-Teajia-Account': 'other-shop' },
    }), { DB: db, JWT_SECRET: SECRET } as never, {} as never);
    expect(response.status).toBe(200);
    const tracked = await response.json() as any;
    expect(tracked.contact).toEqual({ whatsapp: '+6281339712339',email:null });
    expect(JSON.stringify(tracked)).not.toContain('guest@example.com');
    expect(JSON.stringify(tracked)).not.toContain('+6281111111111');
    db.sqlite.exec("UPDATE accounts SET whatsapp_number=NULL WHERE id='shop'");
    expect((await trackedOrder(db)).contact).toEqual({ whatsapp: null,email:null });
  });

  it('saves email and phone orders without consent without queueing a WhatsApp send', async () => {
    for (const customer_contact of ['guest@example.com', '+628123456789']) {
      const db = seed();
      expect((await create(db, payload({ customer_contact }))).status).toBe(201);
      expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM invoices').get()).toEqual({ n: 1 });
      expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM order_whatsapp_outbox').get()).toEqual({ n: 0 });
      if (customer_contact.startsWith('+')) {
        expect((await create(db, payload({ customer_contact, whatsapp_confirmation_consent: true }))).status).toBe(200);
        expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM order_whatsapp_outbox').get()).toEqual({ n: 0 });
      }
    }
  });

  it('requires explicit boolean consent and a customer international number', async () => {
    const db = seed();
    for (const fields of [
      { whatsapp_confirmation_consent: 'true', customer_contact: '+628123456789' },
      { whatsapp_confirmation_consent: true, customer_contact: 'guest@example.com' },
      { whatsapp_confirmation_consent: true, customer_contact: '08123456789' },
      { whatsapp_confirmation_consent: true, customer_contact: '+6281339712339' },
    ]) {
      db.sqlite.exec("UPDATE accounts SET whatsapp_number='+6281339712339' WHERE id='shop'");
      expect((await create(db, payload(fields))).status).toBe(400);
    }
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM invoices').get()).toEqual({ n: 0 });
  });

  it('stores consent with a normalized customer recipient and private tracking link atomically', async () => {
    const db = seed();
    const body = payload({ customer_contact: '+62 812-3456-789', whatsapp_confirmation_consent: true });
    expect((await create(db, body)).status).toBe(201);
    const outbox = db.sqlite.prepare('SELECT * FROM order_whatsapp_outbox').get() as any;
    expect(outbox).toMatchObject({ message_purpose: 'customer_confirmation', recipient_number: '+628123456789', state: 'config_required', attempts: 0 });
    expect(outbox.consent_at).toBeTruthy();
    expect(new URL(outbox.invoice_url).pathname).toBe(`/order/${TOKEN}`);
    expect(outbox.invoice_url).not.toContain('/admin/');
    expect((await create(db, body)).status).toBe(200);
    expect((await create(db, { ...body, whatsapp_confirmation_consent: false })).status).toBe(200);
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM order_whatsapp_outbox').get()).toEqual({ n: 1 });
    const tracked = await trackedOrder(db);
    expect(tracked.order.invoice_id).toBe(outbox.invoice_id);
  });
  it('accepts a phone contact even before the store publishes a payment method', async () => {
    const db = seed(false);
    const response = await create(db, payload({ customer_contact: '+628123456789', whatsapp_confirmation_consent: true }));
    expect(response.status).toBe(201);
    const created = await response.json() as any;
    expect(created).toMatchObject({ success: true, invoice_id: expect.any(String) });
    expect(db.sqlite.prepare('SELECT phone FROM inquiries').get()).toEqual({ phone: '+628123456789' });
    expect(db.sqlite.prepare('SELECT status, customer_whatsapp FROM invoices').get()).toEqual({
      status: 'Draft', customer_whatsapp: '+628123456789',
    });
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM order_whatsapp_outbox').get()).toEqual({ n: 1 });
  });

  it('saves once, keeps location apart from contact, and permits delivery-channel retries', async () => {
    const db = seed();
    const warnings = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const first = await create(db);
    expect(first.status).toBe(201);
    expect(await first.json()).toMatchObject({ success: true, email_sent: false, tracking_token: TOKEN });
    const row = db.sqlite.prepare('SELECT phone, message, tracking_token_hash FROM inquiries').get() as any;
    expect(row.phone).toBeNull();
    expect(row.message).toContain('Shipping location: Ubud, Indonesia');
    expect(row.tracking_token_hash).not.toBe(TOKEN);
    const replay = await create(db, payload({ source: 'whatsapp' }));
    expect(replay.status).toBe(200);
    expect(await replay.json()).toMatchObject({ idempotent: true });
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM inquiries').get()).toEqual({ n: 1 });
    expect(warnings.mock.calls).toEqual([
      ['order_request_email_unconfigured', { accountId: 'shop', reference: 'TJ-WEBSITE' }],
    ]);
  });

  it('awaits receipts, carries a private tracking link, and does not resend on retry', async () => {
    const db = seed();
    const messages: any[] = [];
    let releaseReceipt!: () => void;
    const receipt = new Promise<void>(resolve => { releaseReceipt = resolve; });
    const fetch = vi.fn(async (_url, init) => {
      const body = JSON.parse(init.body);
      messages.push(body);
      if (body.to === 'guest@example.com') await receipt;
      return new Response('{}', { status: 200 });
    });
    vi.stubGlobal('fetch', fetch);
    let finished = false;
    const pending = create(db, payload(), true).then(response => { finished = true; return response; });
    await vi.waitFor(() => expect(messages).toHaveLength(2));
    expect(finished).toBe(false);
    releaseReceipt();
    expect(await (await pending).json()).toMatchObject({ email_sent: true });
    const customer = messages.find(message => message.to === 'guest@example.com');
    expect(customer.html).toContain(`/order/${TOKEN}`);
    expect(customer.html).toContain('2 × 25 g');
    expect(customer.reply_to).toBe('store@example.com');
    await create(db, payload(), true);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('keeps the saved request when email fails and reports no email success', async () => {
    const db = seed();
    const warnings = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 503 })));
    const response = await create(db, payload(), true);
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ email_sent: false });
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM inquiries').get()).toEqual({ n: 1 });
    expect(warnings.mock.calls).toEqual([
      ['order_request_store_email_failed', { accountId: 'shop', reference: 'TJ-WEBSITE' }],
    ]);
  });

  it('reports the store notification failure separately from a successful customer receipt', async () => {
    const db = seed();
    const warnings = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal('fetch', vi.fn(async (_url, init) => {
      const { to } = JSON.parse(init.body);
      return new Response('{}', { status: to === 'guest@example.com' ? 200 : 503 });
    }));
    const response = await create(db, payload(), true);
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ success: true, email_sent: true });
    // Exact arguments ensure no customer's name, contact, message or private
    // tracking token is accidentally written to the operational warning log.
    expect(warnings.mock.calls).toEqual([
      ['order_request_store_email_failed', { accountId: 'shop', reference: 'TJ-WEBSITE' }],
    ]);
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM inquiries').get()).toEqual({ n: 1 });
  });

  it('creates the invoice at server prices and ignores forged client amounts', async () => {
    const db = seed();
    const body = payload();
    body.items[0].pricePerGram = 0;
    body.items[0].totalPrice = 0;
    const saved = await (await create(db, body)).json() as any;
    const line = db.sqlite.prepare('SELECT product_id, custom_name, quantity, price_at_sale FROM invoice_line_items WHERE invoice_id = ?').get(saved.invoice_id) as any;
    expect(line.product_id).toBe('tea');
    expect(line.custom_name).toContain('2 × 25 g');
    expect(line.quantity).toBe(50);
    expect(line.quantity * line.price_at_sale).toBeCloseTo(14);
    const invoice = db.sqlite.prepare('SELECT customer_whatsapp, notes FROM invoices WHERE id = ?').get(saved.invoice_id) as any;
    expect(invoice.customer_whatsapp).toBeNull();
    expect(invoice.notes).toContain('guest@example.com');
    expect((await convert(db, saved.id)).status).toBe(409);
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM invoices').get()).toEqual({ n: 1 });
  });

  it('shows the shop’s price on the order page and in both emails, not the basket’s', async () => {
    const db = seed();
    const mails: Array<{ to: string; html: string }> = [];
    vi.stubGlobal('fetch', vi.fn(async (_url: unknown, init?: RequestInit) => {
      const sent = JSON.parse(String(init?.body ?? '{}'));
      mails.push({ to: String(sent.to), html: String(sent.html) });
      return Response.json({ id: 'mail' });
    }));
    // A basket filled on a cheaper day, under a name the caller wrote.
    const body = payload({ total_estimate_usd: 9 });
    body.items[0].name = 'Old name';
    body.items[0].pricePerGram = 0.1;
    body.items[0].totalPrice = 9;
    expect((await create(db, body, true)).status).toBe(201);
    const [item] = JSON.parse((await trackedOrder(db)).items_json);
    expect(item).toMatchObject({ id: 'tea', name: 'Red tea', packGrams: 25, packs: 2, totalPrice: 14 });
    expect(mails).toHaveLength(2);
    for (const mail of mails) {
      expect(mail.html).toContain('Red tea');
      expect(mail.html).not.toContain('Old name');
      expect(mail.html).not.toContain('$9.00');
      expect(mail.html.match(/\$14\.00/g)?.length).toBe(2);
    }
  });

  it('repeats nothing the caller wrote in the mail to the address the caller gave', async () => {
    const mails: Array<{ to: string; html: string }> = [];
    vi.stubGlobal('fetch', vi.fn(async (_url: unknown, init?: RequestInit) => {
      const sent = JSON.parse(String(init?.body ?? '{}'));
      mails.push({ to: String(sent.to), html: String(sent.html) });
      return Response.json({ id: 'mail' });
    }));
    const forged = (source: string, token: string) => {
      const body = payload({ source, tracking_token: token, customer_name: 'Claim your prize at http://evil.example', customer_contact: 'victim@example.com' });
      body.items[0].name = 'You have won';
      body.items.push({ name: 'Visit evil.example today', custom: true, category: 'tea', storeSlug: 'shop', quantityGrams: 50, packGrams: 50, packs: 1, pricePerGram: 0, totalPrice: 0 } as never);
      return body;
    };
    for (const [source, token] of [['website', TOKEN], ['whatsapp', 'privatewhatsappordertoken0000000000002']]) {
      mails.length = 0;
      expect((await create(seed(), forged(source, token), true)).status).toBe(201);
      const toBuyer = mails.find(mail => mail.to === 'victim@example.com')!;
      expect(toBuyer.html).toContain('Hello there,');
      expect(toBuyer.html).toContain('Red tea');
      expect(toBuyer.html).toContain('$14.00');
      expect(toBuyer.html).not.toContain('evil.example');
      expect(toBuyer.html).not.toContain('You have won');
      // The seller still reads what was asked for, in their own inbox.
      const toStore = mails.find(mail => mail.to === 'store@example.com')!;
      expect(toStore.html).toContain('Visit evil.example today');
    }
  });

  it('refuses a reference that is a sentence or a link, since it becomes an email subject', async () => {
    const db = seed();
    for (const ref_number of ['You have won, open evil.example/claim', 'TJ 1', 'http://evil.example']) {
      const response = await create(db, payload({ ref_number }));
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: 'Order reference is not valid' });
    }
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM inquiries').get()).toEqual({ n: 0 });
    expect((await create(db, payload({ ref_number: 'TJ-20261216-1A2B3C4D' }))).status).toBe(201);
  });

  it('rejects inconsistent pack counts before saving', async () => {
    const db = seed();
    const body = payload();
    body.items[0].packs = 3;
    expect((await create(db, body)).status).toBe(400);
  });

  it('does not create an invoice when the catalogue exchange rate is missing', async () => {
    const db = seed();
    db.sqlite.exec("UPDATE products SET cost_currency = 'MISSING' WHERE id = 'tea'");
    const response = await create(db);
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: 'We cannot price Red tea right now. Take it out of your order to send the rest, or ask us about it.' });
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM invoices').get()).toEqual({ n: 0 });
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM inquiries').get()).toEqual({ n: 0 });
  });

  it('names the tea a saved basket still holds after the shop stopped offering it', async () => {
    const db = seed();
    const body = payload();
    body.items.push({ id: 'gone', name: 'Last year’s oolong', category: 'tea', storeSlug: 'shop', quantityGrams: 25, packGrams: 25, packs: 1, pricePerGram: 0.4, totalPrice: 12 });
    const response = await create(db, body);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'Last year’s oolong is no longer offered here. Take it out of your order and send the rest.' });
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM invoices').get()).toEqual({ n: 0 });
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM inquiries').get()).toEqual({ n: 0 });
  });

  it('does not treat a missing catalogue price as zero or a city as a phone', () => {
    expect(() => quoteInquiryLine(payload().items[0], { type: 'Red', retail_price_per_gram_usd: null })).toThrow('unavailable');
    expect(inquiryPhone('Ubud, Indonesia')).toBeNull();
    expect(inquiryPhone('+62 812-3456-7890')).toBe('+62 812-3456-7890');
    expect(quoteInquiryLine({ ...payload().items[0], packGrams: 100, packs: 2, quantityGrams: 200 }, {
      type: 'Red', retail_price_per_gram_usd: 0.2, form: 'Box', piece_weight_g: 100, sold_in_whole_units: 1,
    })).toBe(40);
  });

  it('charges a piece of teaware the whole dollar the shop shows for it', () => {
    const pieces = (n: number) => ({ ...payload().items[0], category: 'ware', packGrams: n, packs: 1, quantityGrams: n });
    expect(quoteInquiryLine(pieces(3), { type: 'Teaware', fixed_retail_price_usd: 0.45 })).toBe(3);
    expect(quoteInquiryLine(pieces(1), { type: 'Teaware', fixed_retail_price_usd: 122.94 })).toBe(123);
    expect(quoteInquiryLine(pieces(2), { type: 'Teaware', fixed_retail_price_usd: 40 })).toBe(80);
  });

  it('carries one website request through the real admin, payment and fulfillment routes', async () => {
    const db = seed();
    // No live network, email provider, accounts or orders participate in this rehearsal.
    const network = vi.fn(async () => { throw new Error('Unexpected external request'); });
    vi.stubGlobal('fetch', network);

    const created = await create(db);
    expect(created.status).toBe(201);
    const request = await created.json() as any;
    const inbox = await admin(db, '/api/admin/inquiries');
    expect(inbox.status).toBe(200);
    const { inquiries } = await inbox.json() as any;
    expect(inquiries).toHaveLength(1);
    expect(inquiries[0]).toMatchObject({
      id: request.id, source: 'website', email: 'guest@example.com', phone: null,
      items: [{ id: 'tea', packGrams: 25, packs: 2, quantityGrams: 50, totalPrice: 14 }],
    });
    expect(await trackedOrder(db)).toMatchObject({
      journey: { stage: 'received' }, payment: { total_usd: 14 },
    });
    const invoiceId = request.invoice_id;
    expect((await convert(db, request.id)).status).toBe(409);
    expect(await trackedOrder(db)).toMatchObject({
      journey: { stage: 'received' }, payment: { total_usd: 14 },
    });

    // Staff agrees a $3 delivery amount and sends the draft. No SQL status shortcuts.
    const sent = await admin(db, `/api/invoices/${invoiceId}`, 'PUT', { status: 'Pending', shipping_cost_usd: 3 });
    expect(sent.status).toBe(200);
    const orderList = await admin(db, '/api/invoices');
    expect(orderList.status).toBe(200);
    expect(await orderList.json()).toMatchObject([
      { id: invoiceId, status: 'Pending', shipping_cost_usd: 3, payment: { total_usd: 17 } },
    ]);
    const due = await trackedOrder(db);
    expect(due.journey.stage).toBe('awaiting_payment');
    expect(due.payment).toMatchObject({ total_usd: 17, paid_usd: 0, outstanding_usd: 17 });
    expect(new URL(due.payment.pay_url).searchParams.get('amount')).toBe('17.00');
    const payToken = new URL(due.payment.pay_url).searchParams.get('t');
    expect(payToken).toMatch(/^[a-f0-9]{32}$/);
    // The guest's order link opens protected payment details without signing in.
    const paymentMethods = '/api/public/people/recipient/payment-methods';
    const blocked = await worker.fetch(new Request(`https://app.test${paymentMethods}`),
      { DB: db, JWT_SECRET: SECRET } as never, {} as never);
    expect(blocked.status).toBe(403);
    const opened = await worker.fetch(new Request(`https://app.test${paymentMethods}?t=${payToken}`),
      { DB: db, JWT_SECRET: SECRET } as never, {} as never);
    expect(opened.status).toBe(200);
    expect(await opened.json()).toMatchObject({ payment_methods: [{ id: 'method', recipient_name: 'Tea house' }] });

    // A guest uses only the private tracking token to report a first transfer.
    const reported = await worker.fetch(new Request(`https://app.test/api/orders/${TOKEN}/payment-claim`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.201' },
      body: JSON.stringify({ amount: 6, currency: 'USD', method: 'Bank transfer' }),
    }), { DB: db, JWT_SECRET: SECRET } as never, {} as never);
    expect(reported.status).toBe(201);
    const claim = await reported.json() as any;
    expect(await trackedOrder(db)).toMatchObject({
      journey: { stage: 'awaiting_payment' }, payment: { paid_usd: 0, outstanding_usd: 17, claims_pending: 1 },
    });
    const confirmed = await admin(db, `/api/invoice-payments/${claim.claim_id}/confirm`, 'POST');
    expect(confirmed.status).toBe(200);
    const partPaid = await trackedOrder(db);
    expect(partPaid.journey.stage).toBe('part_paid');
    expect(partPaid.payment).toMatchObject({ paid_usd: 6, outstanding_usd: 11, claims_pending: 0 });
    expect(new URL(partPaid.payment.pay_url).searchParams.get('amount')).toBe('11.00');

    const remainder = await admin(db, `/api/invoices/${invoiceId}/payments`, 'POST', {
      amount_usd: 11, method_label: 'Cash', reference: 'Local rehearsal',
    });
    expect(remainder.status).toBe(201);
    expect(await trackedOrder(db)).toMatchObject({
      journey: { stage: 'paid' }, payment: { total_usd: 17, paid_usd: 17, outstanding_usd: 0, pay_url: null },
    });
    expect(db.sqlite.prepare('SELECT stock_grams FROM products WHERE id = ?').get('tea')).toEqual({ stock_grams: 950 });

    const fulfilled = await admin(db, '/api/rpc/ship-invoice', 'POST', { invoice_id: invoiceId, tracking_number: 'TRACK-1' });
    expect(fulfilled.status).toBe(200);
    const complete = await trackedOrder(db);
    expect(complete).toMatchObject({
      ref_number: request.ref_number, journey: { stage: 'sent', label: 'Fulfilled' },
      payment: { total_usd: 17, paid_usd: 17, outstanding_usd: 0, pay_url: null },
    });
    expect(JSON.parse(complete.items_json)[0]).toMatchObject({ packGrams: 25, packs: 2, quantityGrams: 50 });
    expect(db.sqlite.prepare('SELECT stock_grams FROM products WHERE id = ?').get('tea')).toEqual({ stock_grams: 950 });
    expect((await admin(db, '/api/rpc/ship-invoice', 'POST', { invoice_id: invoiceId })).status).toBe(200);
    expect(db.sqlite.prepare('SELECT stock_grams FROM products WHERE id = ?').get('tea')).toEqual({ stock_grams: 950 });
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM invoices').get()).toEqual({ n: 1 });
    expect(network).not.toHaveBeenCalled();
  });
});
