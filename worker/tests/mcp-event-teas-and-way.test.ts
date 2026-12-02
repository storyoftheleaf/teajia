import { afterEach, describe, expect, it } from 'vitest';

import { eventsToolModule } from '../src/mcpTools/events';
import { SqliteD1, seedIdentity } from './helpers/sqliteD1';

/*
 * A session made by voice needs its lineup and its way in, as Manage gives
 * them: the teas a guest sees, and the steps a confirmed guest walks.
 */

const databases: SqliteD1[] = [];
afterEach(() => { while (databases.length) databases.pop()!.close(); });

const AUTH = { accountId: 'acct', userId: 'host', userEmail: 'host@test.dev', tokenId: 'token-one', creatorTier: 'account_owner' };
const H = eventsToolModule.handlers;
const call = (name: keyof typeof H, db: SqliteD1, args: unknown) =>
  H[name]({ DB: db as unknown as D1Database }, AUTH as never, args);

async function confirmed(name: keyof typeof H, db: SqliteD1, args: Record<string, unknown>) {
  const preview = await call(name, db, args) as any;
  expect(preview.confirmation_token, JSON.stringify(preview)).toBeTruthy();
  return await call(name, db, { ...args, confirm: preview.confirmation_token }) as any;
}

function makeDb() {
  const db = new SqliteD1();
  databases.push(db);
  seedIdentity(db, { userId: 'host', accountId: 'acct', accountSlug: 'shop' });
  seedIdentity(db, { userId: 'rival', accountId: 'other-acct', accountSlug: 'other-shop' });
  db.sqlite.prepare(`INSERT INTO events (id, account_id, slug, title, event_date, total_capacity, status, lifecycle_status, requires_approval)
    VALUES ('e1', 'acct', 'bonsai', 'New teas', '2099-12-02T07:30:00.000Z', 6, 'draft', 'draft', 1)`).run();
  return db;
}

function insertProduct(db: SqliteD1, id: string, accountId: string, name: string) {
  db.sqlite.prepare(`INSERT INTO products (id, account_id, product_name, type) VALUES (?, ?, ?, 'Oolong')`).run(id, accountId, name);
}

describe('add_event_teas', () => {
  it('adds the shop\'s teas after the ones already poured', async () => {
    const db = makeDb();
    insertProduct(db, 'p1', 'acct', 'Phoenix Mountain');
    insertProduct(db, 'p2', 'acct', 'Mi Lan Xiang Dancong');
    db.sqlite.prepare(`INSERT INTO event_tea_menu (id, account_id, event_id, product_id, brew_order) VALUES ('m0', 'acct', 'e1', 'p2', 1)`).run();
    const done = await confirmed('add_event_teas', db, { slug: 'bonsai', teas: [{ product_id: 'p1', note: 'Twelve years old' }] });
    expect(done).toMatchObject({ committed: true, added: ['Phoenix Mountain'] });
    const rows = db.sqlite.prepare(`SELECT product_id, custom_description, brew_order FROM event_tea_menu WHERE event_id = 'e1' ORDER BY brew_order`).all();
    expect(rows).toEqual([
      { product_id: 'p2', custom_description: null, brew_order: 1 },
      { product_id: 'p1', custom_description: 'Twelve years old', brew_order: 2 },
    ]);
  });

  it('keeps a tea the shop does not list to its name', async () => {
    const db = makeDb();
    await confirmed('add_event_teas', db, { slug: 'bonsai', teas: [{ name: '2007 Ginseng Pu\'er Cake' }] });
    expect(db.sqlite.prepare(`SELECT product_id, custom_name FROM event_tea_menu WHERE event_id = 'e1'`).all())
      .toEqual([{ product_id: null, custom_name: "2007 Ginseng Pu'er Cake" }]);
  });

  it('refuses another shop\'s tea', async () => {
    const db = makeDb();
    insertProduct(db, 'theirs', 'other-acct', 'Not ours');
    expect(await call('add_event_teas', db, { slug: 'bonsai', teas: [{ product_id: 'theirs' }] })).toMatchObject({ error: 'tea_not_found' });
  });
});

describe('way_in_steps', () => {
  it('writes the steps on update and keeps a photo already on a step', async () => {
    const db = makeDb();
    db.sqlite.prepare(`UPDATE events SET venue_guide = ? WHERE id = 'e1'`)
      .run(JSON.stringify({ steps: [{ description: 'old', image_url: 'https://media.teajia.co/a.jpg' }], emergency_phone: '+62' }));
    await confirmed('update_event', db, { slug: 'bonsai', way_in_steps: ['Park in the guest parking', 'Immediately take a left', 'The last villa on the left, called Soka'] });
    const row = db.sqlite.prepare(`SELECT venue_guide FROM events WHERE id = 'e1'`).get() as { venue_guide: string };
    const way = JSON.parse(row.venue_guide);
    expect(way.emergency_phone).toBe('+62');
    expect(way.steps).toEqual([
      { description: 'Park in the guest parking', image_url: 'https://media.teajia.co/a.jpg' },
      { description: 'Immediately take a left' },
      { description: 'The last villa on the left, called Soka' },
    ]);
  });

  it('refuses an empty step', async () => {
    const db = makeDb();
    await expect(call('update_event', db, { slug: 'bonsai', way_in_steps: ['Park', ' '] })).rejects.toThrow(/sentence/);
  });
});

describe('a client holding an older tool list', () => {
  it('sets steps and teas through update_event, lists sent as their JSON text', async () => {
    const db = makeDb();
    insertProduct(db, 'p1', 'acct', 'Phoenix Mountain');
    await confirmed('update_event', db, { slug: 'bonsai', way_in_steps: JSON.stringify(['Park in the guest parking']) });
    const way = JSON.parse((db.sqlite.prepare(`SELECT venue_guide FROM events WHERE id = 'e1'`).get() as { venue_guide: string }).venue_guide);
    expect(way.steps).toEqual([{ description: 'Park in the guest parking' }]);
    const done = await confirmed('update_event', db, { slug: 'bonsai', teas: JSON.stringify([{ product_id: 'p1' }, { name: '2007 Ginseng Pu\'er Cake' }]) });
    expect(done).toMatchObject({ committed: true, added: ['Phoenix Mountain', "2007 Ginseng Pu'er Cake"] });
  });

  it('refuses teas sent with other fields rather than dropping them', async () => {
    const db = makeDb();
    await expect(call('update_event', db, { slug: 'bonsai', title: 'New', teas: [{ name: 'X' }] })).rejects.toThrow(/alone/);
  });
});
