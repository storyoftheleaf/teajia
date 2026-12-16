import { afterEach, describe, expect, it } from 'vitest';
import worker from '../src/index';
import { readOwnHostCredit } from '../src/hostCreditLedger';
import { SqliteD1, seedIdentity, signedToken } from './helpers/sqliteD1';

// A member's own records (Your tables, the Tea Chest, tea credit) say where
// each tea and sit opens. A tea is linked only when the shop's public reader
// would answer for it, so a draft or hidden tea gets no link, and no answer
// here ever names where a tea was bought from.

const SECRET = 'member-links-secret';
const databases: SqliteD1[] = [];
afterEach(() => databases.splice(0).forEach(db => db.close()));

function database() {
  const db = new SqliteD1();
  databases.push(db);
  return db;
}

async function read(db: SqliteD1, path: string, userId: string, accountId: string) {
  const token = await signedToken(SECRET, {
    sub: userId, email: `${userId}@test.dev`, name: userId, active_account_id: accountId, platform_role: null,
  });
  const response = await worker.fetch(new Request(`https://worker.test${path}`, {
    headers: { Authorization: `Bearer ${token}`, 'X-Teajia-Account': accountId },
  }), { DB: db as any, JWT_SECRET: SECRET } as any);
  expect(response.status).toBe(200);
  return response.json() as Promise<any>;
}

/** A public tea, a draft and a hidden one, each with a vendor on its row. */
function seedTeas(db: SqliteD1, accountId: string) {
  db.sqlite.exec(`
    INSERT INTO products (id, account_id, slug, product_name, given_name, type, origin_region, status, is_public, shown_in_shop, vendor) VALUES
      ('tea-open', '${accountId}', 'north-star', 'Bei Dou', 'North Star', 'Yancha', 'Wuyi', 'Active', 1, 1, 'Secret Vendor'),
      ('tea-draft', '${accountId}', 'still-draft', 'Draft tea', 'Draft tea', 'Sheng', 'Yiwu', 'Draft', 1, 1, 'Secret Vendor'),
      ('tea-hidden', '${accountId}', 'kept-back', 'Hidden tea', 'Hidden tea', 'Sheng', 'Yiwu', 'Active', 0, 0, 'Secret Vendor');
  `);
}

describe("a member's own records link the tea and the sit", () => {
  it('Your tables: words and marked teas carry the public tea and the sit, and nothing for a draft or hidden tea', async () => {
    const db = database();
    const { userId, accountId } = seedIdentity(db, { userId: 'sitter', accountId: 'shop-j', accountSlug: 'the-shop' });
    seedTeas(db, accountId);
    db.sqlite.exec(`
      INSERT INTO customers (id, account_id, name, user_id) VALUES ('cust', '${accountId}', 'Sitter', '${userId}');
      INSERT INTO events (id, account_id, slug, title, event_date, status)
        VALUES ('ev', '${accountId}', 'first-table', 'First table', '2026-04-01', 'active');
      INSERT INTO event_attendees (id, event_id, account_id, customer_id, full_name, phone_number, status, attended, magic_token)
        VALUES ('seat', 'ev', '${accountId}', 'cust', 'Sitter', '9', 'confirmed', 1, 'tok');
      INSERT INTO event_tea_menu (id, event_id, account_id, product_id, brew_order) VALUES
        ('menu-open', 'ev', '${accountId}', 'tea-open', 1),
        ('menu-draft', 'ev', '${accountId}', 'tea-draft', 2),
        ('menu-hidden', 'ev', '${accountId}', 'tea-hidden', 3);
      INSERT INTO event_tasting_notes (id, account_id, event_id, attendee_id, tea_menu_id, impression, is_favorite) VALUES
        ('note-open', '${accountId}', 'ev', 'seat', 'menu-open', 'Cool granite', 1),
        ('note-draft', '${accountId}', 'ev', 'seat', 'menu-draft', 'Green and loud', 1),
        ('note-hidden', '${accountId}', 'ev', 'seat', 'menu-hidden', 'Soft', 0);
    `);

    const journey = await read(db, '/api/me/journey', userId, accountId);
    const byTea = Object.fromEntries(journey.impressions.map((imp: any) => [imp.teaName, imp]));
    expect(byTea['North Star']).toMatchObject({
      productId: 'tea-open', teaPath: '/shop/product/north-star?store=the-shop', eventSlug: 'first-table',
    });
    expect(byTea['Draft tea']).toMatchObject({ productId: null, teaPath: null, eventSlug: 'first-table' });
    expect(byTea['Hidden tea']).toMatchObject({ productId: null, teaPath: null, eventSlug: 'first-table' });
    // The plain names stay as they were, with the same teas beside them and where each opens.
    expect([...journey.favorites].sort()).toEqual(['Draft tea', 'North Star']);
    expect(journey.favoriteTeas.find((tea: any) => tea.name === 'North Star'))
      .toEqual({ name: 'North Star', productId: 'tea-open', teaPath: '/shop/product/north-star?store=the-shop', eventSlug: 'first-table' });
    expect(journey.favoriteTeas.find((tea: any) => tea.name === 'Draft tea'))
      .toEqual({ name: 'Draft tea', productId: null, teaPath: null, eventSlug: 'first-table' });
    expect(JSON.stringify(journey)).not.toMatch(/vendor|supplier|Secret Vendor/i);
  });

  it('a tea of a shop that is not open to the public gets no link', async () => {
    const db = database();
    const { userId, accountId } = seedIdentity(db, { userId: 'sitter', accountId: 'shop-shut', publicEnabled: false });
    seedTeas(db, accountId);
    db.sqlite.exec(`
      INSERT INTO personal_cellar_items (id, owner_user_id, name, grams, linked_product_id) VALUES ('chest-shut', '${userId}', 'North Star', 10, 'tea-open');
    `);
    const { items } = await read(db, '/api/me/cellar', userId, accountId);
    expect(items[0].publicProductId).toBeNull();
  });

  it('Tea Chest: a tea carries its sit, its order and the public tea only', async () => {
    const db = database();
    const { userId, accountId } = seedIdentity(db, { userId: 'keeper', accountId: 'shop-c' });
    seedTeas(db, accountId);
    db.sqlite.exec(`
      INSERT INTO events (id, account_id, slug, title, event_date, status)
        VALUES ('ev', '${accountId}', 'first-table', 'First table', '2026-04-01', 'active');
      INSERT INTO invoices (id, account_id, invoice_number, customer_name, status) VALUES ('inv', '${accountId}', 'TJ-1', 'Keeper', 'Filled');
      INSERT INTO invoice_line_items (id, account_id, invoice_id, product_id, quantity, price_at_sale) VALUES
        ('line-open', '${accountId}', 'inv', 'tea-open', 50, 1),
        ('line-hidden', '${accountId}', 'inv', 'tea-hidden', 50, 1);
      INSERT INTO personal_cellar_items
        (id, owner_user_id, name, grams, linked_product_id, source_kind, source_event_id, source_tea_ref, source_invoice_id, source_invoice_line_id, created_at) VALUES
        ('from-sit', '${userId}', 'North Star', 0, 'tea-open', 'session', 'ev', 'menu-1', NULL, NULL, '2026-04-05'),
        ('from-sit-draft', '${userId}', 'Draft tea', 0, 'tea-draft', 'session', 'ev', 'menu-2', NULL, NULL, '2026-04-04'),
        ('bought-open', '${userId}', 'North Star', 50, NULL, 'bought', NULL, NULL, 'inv', 'line-open', '2026-04-03'),
        ('bought-hidden', '${userId}', 'Hidden tea', 50, NULL, 'bought', NULL, NULL, 'inv', 'line-hidden', '2026-04-02'),
        ('own', '${userId}', 'My own cake', 357, NULL, 'own', NULL, NULL, NULL, NULL, '2026-04-01');
    `);

    const { items } = await read(db, '/api/me/cellar', userId, accountId);
    const byId = Object.fromEntries(items.map((item: any) => [item.id, item]));
    expect(byId['from-sit']).toMatchObject({ publicProductId: 'tea-open', source: { kind: 'session', eventSlug: 'first-table', eventTitle: 'First table' } });
    expect(byId['from-sit-draft']).toMatchObject({ publicProductId: null, source: { eventSlug: 'first-table' } });
    expect(byId['bought-open']).toMatchObject({ publicProductId: 'tea-open', source: { kind: 'bought', invoiceId: 'inv', eventSlug: null } });
    expect(byId['bought-hidden'].publicProductId).toBeNull();
    expect(byId.own).toMatchObject({ publicProductId: null, source: { kind: 'own', eventSlug: null } });
    expect(JSON.stringify(items)).not.toMatch(/vendor|supplier|Secret Vendor/i);
  });

  it("tea credit: a line says whether its table is the host's own hosted table", async () => {
    const db = database();
    seedIdentity(db, { userId: 'adrian', accountId: 'shop', role: 'owner' });
    seedIdentity(db, { userId: 'host', accountId: 'host-home', role: 'owner' });
    db.sqlite.exec(`
      UPDATE accounts SET personal_inventory_user_id = 'host', owner_user_id = 'host' WHERE id = 'host-home';
      INSERT INTO events (id, account_id, slug, title, event_date, host_user_id) VALUES
        ('own-table', 'host-home', 'own', 'My table', '2026-01-10', 'host'),
        ('shop-sit', 'shop', 'sit', 'A shop sit', '2026-01-11', NULL);
      INSERT INTO host_credit_entries
        (id, account_id, host_user_id, kind, amount, currency, source_inquiry_id, event_id, invoice_id, invoice_line_id, basis_amount, basis_currency, created_by, created_at) VALUES
        ('p-own', 'shop', 'host', 'pending', 2.5, 'USD', 'inq-1', 'own-table', 'inv-1', 'line-1', 25, 'USD', 'system', '2026-01-12'),
        ('p-shop', 'shop', 'host', 'pending', 2.5, 'USD', 'inq-2', 'shop-sit', 'inv-2', 'line-2', 25, 'USD', 'system', '2026-01-13');
    `);
    const { lines } = await readOwnHostCredit(db as unknown as D1Database, 'host');
    const byEvent = Object.fromEntries(lines.map(line => [line.event_id, line.own_table]));
    expect(byEvent).toEqual({ 'own-table': true, 'shop-sit': false });
  });
});
