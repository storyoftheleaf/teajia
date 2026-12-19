import { afterEach, describe, expect, it } from 'vitest';
import { SqliteD1 } from './helpers/sqliteD1';
import { listingNeedsEntryRefusal, readWisdomEntryRequests, requestWisdomEntry } from '../src/wisdomEntryRequests';
import ids from '../../shared/needsYou/wisdomEntryIds.json';

// List in Shop waits for a tea's About this tea, and "Write it now" starts the
// writing in one tap (Adrian, 2026-12-16: "easy to activate and write it out
// rather than waiting forever"). "List anyway" is his own way through.

const databases: SqliteD1[] = [];
afterEach(() => { while (databases.length) databases.pop()!.close(); });
const WRITTEN = (ids as string[])[0];

function seed() {
  const db = new SqliteD1('schema');
  databases.push(db);
  const add = (id: string, type: string, status: string, isPublic: number, shown: number) => db.sqlite.prepare(
    `INSERT INTO products (id, account_id, product_name, type, status, is_public, shown_in_shop) VALUES (?, 'acc', ?, ?, ?, ?, ?)`,
  ).run(id, `Tea ${id}`, type, status, isPublic, shown);
  add('new-tea', 'Oolong', 'Active', 0, 1);
  add('pot', 'Teaware', 'Active', 0, 1);
  add('live', 'Oolong', 'Active', 1, 1);
  add(WRITTEN, 'Oolong', 'Active', 0, 1);
  return { DB: db as unknown as D1Database };
}

describe('List in Shop waits for About this tea', () => {
  it('refuses putting a tea with no entry in front of buyers, unless listed anyway', async () => {
    const env = seed();
    expect(await listingNeedsEntryRefusal(env, 'acc', 'new-tea', { isPublic: true }, false)).toMatchObject({ code: 'no_wisdom_entry', details: { requested: false } });
    expect(await listingNeedsEntryRefusal(env, 'acc', 'new-tea', { isPublic: true }, true)).toBeNull();
  });

  it('lets through teaware, a tea with its entry, hiding, and a tea already live', async () => {
    const env = seed();
    expect(await listingNeedsEntryRefusal(env, 'acc', 'pot', { isPublic: true }, false)).toBeNull();
    expect(await listingNeedsEntryRefusal(env, 'acc', WRITTEN, { isPublic: true }, false)).toBeNull();
    expect(await listingNeedsEntryRefusal(env, 'acc', 'new-tea', { isPublic: false }, false)).toBeNull();
    expect(await listingNeedsEntryRefusal(env, 'acc', 'live', { isPublic: true }, false)).toBeNull();
  });

  it('Write it now leaves one request the writing agents read', async () => {
    const env = seed();
    await requestWisdomEntry(env, 'acc', 'new-tea', 'adrian@example.com', true);
    await requestWisdomEntry(env, 'acc', 'new-tea', 'adrian@example.com', true);
    const open = await readWisdomEntryRequests(env, 'acc');
    expect(open.to_write.map(row => row.product_id)).toEqual(['new-tea']);
    expect(open.ready_to_list).toEqual([]);
    expect(await listingNeedsEntryRefusal(env, 'acc', 'new-tea', { isPublic: true }, false)).toMatchObject({ details: { requested: true } });
  });

  it('a written entry for a tea he asked to list waits to be listed', async () => {
    const env = seed();
    await requestWisdomEntry(env, 'acc', WRITTEN, null, true);
    const open = await readWisdomEntryRequests(env, 'acc');
    expect(open.to_write).toEqual([]);
    expect(open.ready_to_list.map(row => row.product_id)).toEqual([WRITTEN]);
  });
});
