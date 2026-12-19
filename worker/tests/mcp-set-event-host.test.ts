import { afterEach, describe, expect, it } from 'vitest';

import { eventsToolModule } from '../src/mcpTools/events';
import { SqliteD1, seedIdentity } from './helpers/sqliteD1';

// A session's invitation names its host: "Adrian invites you" (2026-12-02).

const databases: SqliteD1[] = [];
afterEach(() => { while (databases.length) databases.pop()!.close(); });

const AUTH = { accountId: 'acct', userId: 'host', userEmail: 'host@test.dev', tokenId: 'token-one', creatorTier: 'account_owner' };
const H = eventsToolModule.handlers;
const call = (db: SqliteD1, args: unknown) => H.set_event_host({ DB: db as unknown as D1Database }, AUTH as never, args);

function makeDb() {
  const db = new SqliteD1();
  databases.push(db);
  seedIdentity(db, { userId: 'host', accountId: 'acct', accountSlug: 'shop' });
  seedIdentity(db, { userId: 'rival', accountId: 'other-acct', accountSlug: 'other-shop' });
  db.sqlite.prepare(`INSERT INTO events (id, account_id, slug, title, event_date, total_capacity, status, lifecycle_status, requires_approval)
    VALUES ('e1', 'acct', 'bonsai', 'New teas', '2099-12-02T07:30:00.000Z', 6, 'active', 'published', 1)`).run();
  db.sqlite.prepare(`INSERT INTO contributors (id, account_id, display_name, is_published) VALUES ('adrian', 'acct', 'Adrian Rasmussen', 1), ('theirs', 'other-acct', 'Someone Else', 1), ('draft', 'acct', 'Not Yet', 0)`).run();
  db.sqlite.prepare(`INSERT INTO contributor_accounts (contributor_id, account_id) VALUES ('adrian', 'acct'), ('theirs', 'other-acct'), ('draft', 'acct')`).run();
  return db;
}

describe('set_event_host', () => {
  it('makes a person of the shop the lead host, once, after a preview', async () => {
    const db = makeDb();
    const preview = await call(db, { slug: 'bonsai', contributor_id: 'adrian' }) as any;
    expect(preview.confirmation_token, JSON.stringify(preview)).toBeTruthy();
    expect(db.sqlite.prepare(`SELECT count(*) n FROM event_contributors`).get()).toEqual({ n: 0 });
    expect(await call(db, { slug: 'bonsai', confirm: preview.confirmation_token })).toMatchObject({ committed: true, host: 'Adrian Rasmussen' });
    const again = await call(db, { slug: 'bonsai', contributor_id: 'adrian' }) as any;
    await call(db, { slug: 'bonsai', confirm: again.confirmation_token });
    expect(db.sqlite.prepare(`SELECT contributor_id, role, is_public FROM event_contributors WHERE event_id = 'e1'`).all())
      .toEqual([{ contributor_id: 'adrian', role: 'lead_host', is_public: 1 }]);
  });

  it("refuses another shop's person, and one whose page is not published", async () => {
    const db = makeDb();
    expect(await call(db, { slug: 'bonsai', contributor_id: 'theirs' })).toMatchObject({ error: 'person_not_found' });
    expect(await call(db, { slug: 'bonsai', contributor_id: 'draft' })).toMatchObject({ error: 'person_not_found' });
  });

  it('is reached through update_event by a client with an older tool list', async () => {
    const db = makeDb();
    const update = (args: unknown) => H.update_event({ DB: db as unknown as D1Database }, AUTH as never, args);
    const preview = await update({ slug: 'bonsai', host_contributor_id: 'adrian' }) as any;
    expect(await update({ slug: 'bonsai', host_contributor_id: 'adrian', confirm: preview.confirmation_token })).toMatchObject({ committed: true });
    expect(db.sqlite.prepare(`SELECT contributor_id FROM event_contributors WHERE role = 'lead_host'`).all()).toEqual([{ contributor_id: 'adrian' }]);
  });
});
