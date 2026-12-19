import { afterEach, describe, expect, it } from 'vitest';
import worker from '../src/index';
import { seedIdentity, signedToken, SqliteD1 } from './helpers/sqliteD1';

const secret = 'unpublished-teaware-clay-test';
const databases: SqliteD1[] = [];
afterEach(() => { databases.splice(0).forEach(database => database.close()); });

async function fixture() {
  const db = new SqliteD1();
  databases.push(db);
  const owner = seedIdentity(db, { accountId: 'clay-shop', userId: 'clay-owner' });
  const other = seedIdentity(db, { accountId: 'different-shop', userId: 'different-owner' });
  const stockOnly = seedIdentity(db, { accountId: 'clay-shop', userId: 'stock-staff', role: 'staff', bundles: ['stock'] });
  db.exec(`INSERT INTO products (id, account_id, type, product_name, status, is_public, shown_in_shop, teaware_details)
    VALUES ('draft-pot','clay-shop','Teaware','Draft pot','Draft',0,0,'{"mark":"長樂","is_yixing":false,"future_field":"preserve"}'),
      ('hidden-pot','clay-shop','Teaware','Hidden pot','Active',1,0,'{}'),
      ('public-pot','clay-shop','Teaware','Public pot','Active',1,1,'{"clay_type":"Duanni"}'),
      ('archived-pot','clay-shop','Teaware','Archived pot','Archived',0,0,'{}'),
      ('draft-tea','clay-shop','White','Draft tea','Draft',0,0,NULL),
      ('other-pot','different-shop','Teaware','Another shop pot','Draft',0,0,'{}');`);
  const creds = async (identity: typeof owner, role = 'owner') => ({
    account: identity.accountId,
    token: await signedToken(secret, { sub: identity.userId, email: identity.email, active_account_id: identity.accountId, role }),
  });
  const ownerCredentials = await creds(owner);
  const call = (id: string, body: unknown, credentials: { account: string; token: string } | null = ownerCredentials) =>
    worker.fetch(new Request(`https://worker.test/api/products/${id}/catalog`, {
      method: 'PUT',
      headers: credentials ? {
        Authorization: 'Bearer ' + credentials.token, 'X-Teajia-Account': credentials.account, 'Content-Type': 'application/json',
      } : { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }), { DB: db, JWT_SECRET: secret } as any);
  return { db, call, otherCredentials: await creds(other), staffCredentials: await creds(stockOnly, 'staff') };
}

describe('unpublished teaware clay editing', () => {
  it('merges and clears the clay choice while preserving all other facts and privacy', async () => {
    const { db, call } = await fixture();
    const choice = await call('draft-pot', { teaware_details: { clay_type: '  Possibly Duanni  ' } });
    expect(choice.status, await choice.clone().text()).toBe(200);
    const row = () => db.sqlite.prepare(
      "SELECT teaware_details, is_public, shown_in_shop, stock_known_at FROM products WHERE id = 'draft-pot'",
    ).get();
    expect(row()).toMatchObject({ is_public: 0, shown_in_shop: 0, stock_known_at: null });
    expect(JSON.parse(String(row()?.teaware_details)))
      .toEqual({ mark: '長樂', is_yixing: false, future_field: 'preserve', clay_type: 'Possibly Duanni' });

    const cleared = await call('draft-pot', { teaware_details: { clay_type: null } });
    expect(cleared.status, await cleared.clone().text()).toBe(200);
    expect(JSON.parse(String(row()?.teaware_details)))
      .toEqual({ mark: '長樂', is_yixing: false, future_field: 'preserve' });

    expect((await call('hidden-pot', { teaware_details: { clay_type: 'Zini' } })).status).toBe(200);
    expect(db.sqlite.prepare("SELECT is_public, shown_in_shop FROM products WHERE id = 'hidden-pot'").get())
      .toMatchObject({ is_public: 1, shown_in_shop: 0 });
  });

  it('refuses published, archived, non-teaware, cross-account and unscoped writes', async () => {
    const { db, call, otherCredentials, staffCredentials } = await fixture();
    const update = { teaware_details: { clay_type: 'Hongni' } };
    for (const id of ['public-pot', 'archived-pot', 'draft-tea']) {
      const response = await call(id, update);
      expect(response.status, await response.clone().text()).toBe(409);
    }
    expect((await call('draft-pot', update, otherCredentials)).status).toBe(404);
    expect((await call('draft-pot', update, staffCredentials)).status).toBe(403);
    expect((await call('draft-pot', update, null)).status).toBe(401);
    expect(db.sqlite.prepare("SELECT teaware_details FROM products WHERE id = 'public-pot'").get())
      .toMatchObject({ teaware_details: '{"clay_type":"Duanni"}' });
  });

  it('refuses a blank value and mixed updates on the quick edit path', async () => {
    const { call } = await fixture();
    for (const body of [
      { teaware_details: { clay_type: ' ' } },
      { teaware_details: { clay_type: 'Duanni', mark: 'Replacement' } },
      { teaware_details: { clay_type: 'Duanni' }, form: 'Other' },
      { teaware_details: null },
    ]) {
      expect((await call('draft-pot', body)).status).toBe(400);
    }
  });
});
