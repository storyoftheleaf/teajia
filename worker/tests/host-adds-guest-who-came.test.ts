// A guest who came without a seat (asked on WhatsApp) is added by the host
// after the table, so they get a thank-you link like everyone else
// (Adrian, 2026-12-15).
import { afterEach, beforeEach, expect, it } from 'vitest';
import { addGuestWhoCame, markWhoCame, type OwnHostedTable } from '../src/hostTableGuests';
import { issueAfterSitLink } from '../src/afterSitAccess';
import { seedIdentity, SqliteD1 } from './helpers/sqliteD1';

let db: SqliteD1;
const d1 = () => db as unknown as D1Database;
const table: OwnHostedTable = {
  id: 'sit', account_id: 'home', slug: 'the-return', title: 'The return from China',
  event_date: '2026-12-15T03:00:00.000Z', event_end_date: null, timezone: 'Asia/Makassar',
  door: 'request', total_capacity: 10, lifecycle_status: 'published',
};
const after = new Date('2026-12-15T13:00:00Z');

beforeEach(() => {
  db = new SqliteD1('migrations');
  seedIdentity(db, { userId: 'adrian', accountId: 'home' });
  db.exec(`INSERT INTO events (id, account_id, slug, title, event_date, lifecycle_status)
    VALUES ('sit', 'home', 'the-return', 'The return from China', '2026-12-15T03:00:00.000Z', 'published')`);
});
afterEach(() => db.close());

it('adds someone who came, with their number, only once the table has ended', async () => {
  expect(await addGuestWhoCame(d1(), table, { name: 'Mei' }, new Date('2026-12-15T02:00:00Z')))
    .toMatchObject({ refused: { code: 'hosted_table_not_ended' } });
  const added = await addGuestWhoCame(d1(), table, { name: ' Mei ', phone: '+62 812 0000 1111' }, after);
  expect(added).toMatchObject({ ok: true });
  const id = (added as { attendee_id: string }).attendee_id;
  expect(db.sqlite.prepare('SELECT full_name, phone_number, status, attended, source FROM event_attendees WHERE id = ?').get(id))
    .toEqual({ full_name: 'Mei', phone_number: '+62 812 0000 1111', status: 'confirmed', attended: 1, source: 'host_added' });
  expect(await addGuestWhoCame(d1(), table, { name: 'Mei again', phone: '+62 812 0000 1111' }, after))
    .toMatchObject({ refused: { code: 'hosted_table_guest_known' } });
  expect(await addGuestWhoCame(d1(), table, { name: '  ' }, after)).toMatchObject({ refused: { code: 'hosted_table_guest_name' } });
});

it('gives them a thank-you link once the host saves who came', async () => {
  const added = await addGuestWhoCame(d1(), table, { name: 'Jun' }, after) as { attendee_id: string };
  expect(await markWhoCame(d1(), table, [added.attendee_id], after)).toEqual({ ok: true });
  expect(await issueAfterSitLink(d1(), { attendeeId: added.attendee_id, eventId: 'sit', accountId: 'home' })).toMatchObject({ credential: expect.any(String) });
});
