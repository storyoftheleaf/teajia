import { afterEach, describe, expect, it } from 'vitest';
import { SqliteD1, seedIdentity } from './helpers/sqliteD1';
import { isShopFillKey, listMapFills, saveMapFill } from '../src/logisticsMapFills';

const databases: SqliteD1[] = [];
afterEach(() => databases.splice(0).forEach(db => db.close()));
function fixture() {
  const db = new SqliteD1('migrations'); databases.push(db);
  seedIdentity(db, { userId: 'owner', accountId: 'shop' });
  seedIdentity(db, { userId: 'other', accountId: 'other' });
  return { env: { DB: db as unknown as D1Database }, shop: { accountId: 'shop', userId: 'owner' }, other: { accountId: 'other', userId: 'other' } };
}

describe('logistics map fills kept in the shop', () => {
  it('keeps days, hubs, paperwork and answers per account, and clears on null', async () => {
    const f = fixture();
    await saveMapFill(f.env, f.shop, 'cn-air:days', 6);
    await saveMapFill(f.env, f.shop, 'place:bali-cargo:hub', 'Guangzhou, Baiyun warehouse');
    await saveMapFill(f.env, f.shop, 'border:au:paper', { ok: true, note: 'BICON permit for peel teas' });
    await saveMapFill(f.env, f.shop, 'lane:bali-australia:answer', 'EMS takes 9 days');
    await saveMapFill(f.env, f.shop, 'svc:abc-123:carrier', 'Suibo');
    expect(await listMapFills(f.env, 'shop')).toEqual({
      'border:au:paper': { ok: true, note: 'BICON permit for peel teas' },
      'cn-air:days': 6,
      'lane:bali-australia:answer': 'EMS takes 9 days',
      'place:bali-cargo:hub': 'Guangzhou, Baiyun warehouse',
      'svc:abc-123:carrier': 'Suibo',
    });
    expect(await listMapFills(f.env, 'other')).toEqual({});
    await saveMapFill(f.env, f.shop, 'cn-air:days', 8);
    await saveMapFill(f.env, f.shop, 'place:bali-cargo:hub', null);
    const after = await listMapFills(f.env, 'shop');
    expect(after['cn-air:days']).toBe(8);
    expect(after['place:bali-cargo:hub']).toBeUndefined();
  });

  it('never keeps a rate, a photo or a seller place, and checks shapes', async () => {
    const f = fixture();
    expect(isShopFillKey('cn-air:rate')).toBe(false);
    expect(isShopFillKey('bill:cn-air:photo')).toBe(false);
    expect(isShopFillKey('seller:Lao Zhang:place')).toBe(false);
    await expect(saveMapFill(f.env, f.shop, 'cn-air:rate', { n: 1, cur: 'Yuan' })).rejects.toMatchObject({ status: 400 });
    await expect(saveMapFill(f.env, f.shop, 'border:au:paper', 'yes')).rejects.toThrow('Paperwork');
    await expect(saveMapFill(f.env, f.shop, 'cn-air:carrier', 5)).rejects.toThrow('text');
    expect(await listMapFills(f.env, 'shop')).toEqual({});
  });
});
