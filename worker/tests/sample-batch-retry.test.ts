import { describe, expect, it } from 'vitest';
import worker from '../src/index';
import { seedIdentity, signedToken, SqliteD1 } from './helpers/sqliteD1';

async function staff(db: SqliteD1, userId: string, accountId = 'bali', bundles = ['gather']) {
  const { email } = seedIdentity(db, { userId, accountId, role: 'staff', bundles });
  const token = await signedToken('test-secret', { sub: userId, email, active_account_id: accountId });
  return (path: string, body: object) => worker.fetch(new Request('https://worker.test/api/' + path, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'X-Teajia-Account': accountId, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }), { DB: db as any, JWT_SECRET: 'test-secret' } as any);
}

describe('Samples staff saving a batch', () => {
  const path = 'admin/sample-sets';
  const batch = { id: 'january', name: 'January', purpose: 'panel', shared_with: ['panel-a'], archived: false };

  it('recognizes a lost acknowledgement only for the same author, shop and unchanged batch', async () => {
    const db = new SqliteD1('migrations');
    try {
      const send = await staff(db, 'mei');
      const first = await send(path, batch);
      expect(first.status).toBe(201);
      const saved = await first.json();
      const retry = await send(path, batch);
      expect(retry.status).toBe(200);
      expect(await retry.json()).toEqual(saved);
      expect((await send(path, { ...batch, purpose: 'event' })).status).toBe(409);

      for (const other of [await staff(db, 'rui'), await staff(db, 'li', 'java')]) {
        const conflict = await other(path, { ...batch, name: 'Different name' });
        expect(conflict.status).toBe(409);
        const refusal = await conflict.json();
        expect(refusal).not.toHaveProperty('shop_name');
        expect(JSON.stringify(refusal)).not.toContain('panel-a');
      }
      db.exec("UPDATE tea_sample_sets SET name = 'After a later edit' WHERE id = 'january'");
      const renamed = await send(path, batch);
      expect(renamed.status).toBe(409);
      expect(await renamed.json()).toMatchObject({ shop_name: 'After a later edit' });
      const accepted = await send(path, { ...batch, name: 'After a later edit' });
      expect(accepted.status).toBe(200);
      const changedPurpose = await send(path, { ...batch, purpose: 'event' });
      expect(changedPurpose.status).toBe(409);
      expect(await changedPurpose.json()).not.toHaveProperty('shop_name');
      db.exec("UPDATE tea_sample_sets SET source_id = 'another-source' WHERE id = 'january'");
      const changedSupplier = await send(path, batch);
      expect(changedSupplier.status).toBe(409);
      expect(await changedSupplier.json()).not.toHaveProperty('shop_name');
      expect(db.sqlite.prepare('SELECT name, purpose, account_id, user_id FROM tea_sample_sets').all())
        .toEqual([{ name: 'After a later edit', purpose: 'panel', account_id: 'bali', user_id: 'mei' }]);
      expect(db.sqlite.prepare("SELECT id FROM activity_logs WHERE action = 'sample_set_created'").all()).toHaveLength(1);
    } finally {
      db.close();
    }
  });

  it.each(['sourcing', 'customer-gifted', 'event', 'panel'])('keeps a gather staff member’s %s tea in the batch they selected', async purpose => {
    const db = new SqliteD1('migrations');
    try {
      const send = await staff(db, 'mei');
      expect((await send(path, { ...batch, purpose })).status).toBe(201);
      const entries = [{ id: 'tea', name: 'Shui Xian', sample_state: 'received', sample_set_id: batch.id }];
      const saved = await send('compass/sync', { entries });
      expect(await saved.json()).toMatchObject({ syncedIds: ['tea'] });
      const result = await send('admin/samples', { id: 'local', set_id: batch.id, compass_entry_id: 'tea', grams: 8.25 });
      expect(await result.json()).toMatchObject({ set_id: batch.id, grams: 8.25, grams_known: true });
      expect((await send('compass/sync', { entries })).status).toBe(200);
      expect(db.sqlite.prepare('SELECT set_id, grams FROM tea_samples').all()).toEqual([{ set_id: batch.id, grams: 8.25 }]);
      expect(db.sqlite.prepare('SELECT id FROM tea_sample_sets').all()).toEqual([{ id: batch.id }]);
    } finally {
      db.close();
    }
  });
});
