import { expect, it } from 'vitest';
import worker from '../src/index';
import { seedIdentity, signedToken, SqliteD1 } from './helpers/sqliteD1';

it('limits mixed contact history and its summaries to the employee’s relationship capabilities', async () => {
  const db = new SqliteD1('migrations');
  try {
    const accountId = 'shop';
    for (const bundle of ['sell', 'gather', 'stock']) {
      seedIdentity(db, { accountId, userId: bundle, role: 'staff', bundles: [bundle] });
    }
    seedIdentity(db, { accountId, userId: 'owner', role: 'owner' });
    db.sqlite.exec(`
      INSERT INTO customers (id, account_id, name) VALUES ('mixed', 'shop', 'Fixture mixed contact');
      INSERT OR IGNORE INTO contact_relationships (account_id, customer_id, kind) VALUES
        ('shop', 'mixed', 'buyer'), ('shop', 'mixed', 'event_guest');
      INSERT INTO contact_private_notes (account_id, customer_id, body) VALUES ('shop', 'mixed', 'Fixture owner memory');
      INSERT INTO products (id, account_id, product_name, type, cost_amount, cost_currency)
        VALUES ('bought', 'shop', 'Fixture purchased tea', 'Oolong', 5, 'USD');
      INSERT INTO invoices (id, account_id, invoice_number, customer_id, status)
        VALUES ('order', 'shop', 'FIXTURE-HISTORY', 'mixed', 'Filled');
      INSERT INTO invoice_line_items (id, account_id, invoice_id, product_id, quantity, price_at_sale)
        VALUES ('line', 'shop', 'order', 'bought', 15.125, 2);
      INSERT INTO events (id, account_id, slug, title, event_date, status)
        VALUES ('sit', 'shop', 'synthetic-sit', 'Fixture closed sit', '2026-11-21', 'active');
      INSERT INTO event_attendees (id, account_id, event_id, customer_id, full_name, status, attended, magic_token)
        VALUES ('seat', 'shop', 'sit', 'mixed', 'Fixture mixed contact', 'confirmed', 1, 'fixture-person-seat');
      INSERT INTO event_tea_menu (id, account_id, event_id, custom_name, brew_order)
        VALUES ('menu', 'shop', 'sit', 'Fixture event tea', 1);
      INSERT INTO event_tasting_notes (id, account_id, event_id, attendee_id, tea_menu_id, impression)
        VALUES ('tasted', 'shop', 'sit', 'seat', 'menu', 'Fixture event impression');
    `);
    const secret = 'fixture-customer-history';
    const read = async (userId: string, path: string) => {
      const token = await signedToken(secret, { sub: userId, email: `${userId}@test.dev`, active_account_id: accountId });
      const response = await worker.fetch(new Request(`https://fixture.test${path}`, { headers: {
        Authorization: `Bearer ${token}`, 'X-Teajia-Account': accountId,
      } }), { DB: db as never, JWT_SECRET: secret } as never);
      return { status: response.status, body: await response.json() };
    };
    const teas = '/api/customers/mixed/teas';
    const journey = '/api/admin/customers/mixed/journey';
    const note = '/api/customers/mixed/private-notes';
    for (const [userId, expected] of [
      ['sell', { sources: ['purchased'], count: 1, spent: 30.25, events: 0, favorites: ['Fixture purchased tea'], impressions: [] }],
      ['gather', { sources: ['tasted_at_event'], count: 0, spent: 0, events: 1, favorites: ['Fixture event tea'], impressions: [expect.objectContaining({ text: 'Fixture event impression' })] }],
      ['owner', { sources: ['purchased', 'tasted_at_event'], count: 1, spent: 30.25, events: 1, favorites: ['Fixture purchased tea'], impressions: [expect.objectContaining({ text: 'Fixture event impression' })] }],
    ] as const) {
      const rows = await read(userId, '/api/customers');
      expect.soft(rows.status).toBe(200);
      expect.soft(rows.body).toContainEqual(expect.objectContaining({ id: 'mixed', order_count: expected.count,
        total_spent_usd: expected.spent, event_count: expected.events }));
      const teaHistory = await read(userId, teas);
      expect.soft(teaHistory.status).toBe(200);
      expect.soft((teaHistory.body as { source: string }[]).map(row => row.source)).toEqual(expected.sources);
      expect.soft(await read(userId, journey)).toMatchObject({ status: 200, body: {
        sessionsAttended: expected.events, favorites: expected.favorites, impressions: expected.impressions,
      } });
      expect.soft((await read(userId, note)).status).toBe(userId === 'owner' ? 200 : 403);
    }
    expect.soft((await read('stock', teas)).status).toBe(403);
    expect.soft((await read('stock', journey)).status).toBe(403);
    expect(await read('owner', note)).toMatchObject({ body: { body: 'Fixture owner memory' } });
  } finally {
    db.close();
  }
});
