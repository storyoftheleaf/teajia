import { afterEach, expect, it } from 'vitest';
import { readHostTableRecap } from '../src/hostTableRecap';
import { seedIdentity, SqliteD1 } from './helpers/sqliteD1';

// A host's published recap has a page only where the table itself may be
// opened by anyone. The host's own page links to it only then.
const databases: SqliteD1[] = [];
afterEach(() => databases.splice(0).forEach(db => db.close()));

const recapOf = async (visibility: string, recapStatus = 'published') => {
  const db = new SqliteD1('migrations'); databases.push(db);
  seedIdentity(db, { userId: 'host', accountId: 'shop' });
  db.sqlite.exec(`
    UPDATE accounts SET public_enabled = 1, status = 'active' WHERE id = 'shop';
    INSERT INTO events (id, account_id, slug, title, event_date, status, lifecycle_status, recap_status, public_visibility)
    VALUES ('sit', 'shop', 'courtyard', 'Tea in the courtyard', '2026-12-01T18:00', 'closed', 'completed', '${recapStatus}', '${visibility}');
    INSERT INTO event_post_session (id, account_id, event_id, session_notes) VALUES ('ps', 'shop', 'sit', 'Two oolongs and rain.');
  `);
  return readHostTableRecap(db as unknown as D1Database, { id: 'sit', account_id: 'shop', slug: 'courtyard' } as never);
};

it('says a published recap is shown when the table is public', async () => {
  expect(await recapOf('public')).toMatchObject({ published: true, shown: true, words: 'Two oolongs and rain.' });
});

it('says a published recap has no page when the table goes by its link only', async () => {
  expect(await recapOf('unlisted')).toMatchObject({ published: true, shown: false, has_page: false });
});

it('offers publishing only where a recap would have a page', async () => {
  // A public table not yet published: nothing shown, and Publish has somewhere to go.
  expect(await recapOf('public', 'draft')).toMatchObject({ published: false, shown: false, has_page: true });
  // A table that goes by its link: the host saves, and the guests read it on their after page.
  expect(await recapOf('unlisted', 'draft')).toMatchObject({ published: false, shown: false, has_page: false });
});
