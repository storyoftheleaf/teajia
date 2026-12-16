import { afterEach, describe, expect, it } from 'vitest';
import worker from '../src/index';
import { SqliteD1, seedIdentity } from './helpers/sqliteD1';

// The public answer for a session names the place and never the way to it.
// The address, the map link and the photographed way in are for a confirmed
// guest only, on their own page. Launch 2, slice H0.
const databases: SqliteD1[] = [];
afterEach(() => databases.splice(0).forEach(db => db.close()));

describe('the public session answer', () => {
  it('carries the place name and area, never the address, map link or way in', async () => {
    const db = new SqliteD1('migrations'); databases.push(db);
    seedIdentity(db, { userId: 'host', accountId: 'shop' });
    db.sqlite.exec(`
      UPDATE accounts SET public_enabled = 1, status = 'active' WHERE id = 'shop';
      INSERT INTO events (id, account_id, slug, title, event_date, status, public_visibility, total_capacity,
        location_name, area_hint, address_text, map_link, venue_guide)
      VALUES ('sit', 'shop', 'courtyard', 'Tea in the courtyard', '2026-12-01T18:00', 'active', 'unlisted', 8,
        'The courtyard', 'Near the market', 'Jalan Rahasia 7', 'https://maps.example/secret',
        '${JSON.stringify({ steps: [{ text: 'Blue gate on the left', image: 'https://img.example/gate.jpg' }], parking: 'Behind the bakery' })}');
    `);
    const response = await worker.fetch(new Request('https://app.test/api/events/courtyard/public'),
      { DB: db } as never, { waitUntil: () => undefined } as never);
    expect(response.status).toBe(200);
    const text = await response.text();
    const body = JSON.parse(text) as Record<string, unknown>;
    expect(body).toMatchObject({ location_name: 'The courtyard', area_hint: 'Near the market' });
    for (const key of ['address_text', 'map_link', 'venue_guide']) expect(body).not.toHaveProperty(key);
    for (const secret of ['Jalan Rahasia', 'maps.example', 'Blue gate', 'gate.jpg', 'bakery']) expect(text).not.toContain(secret);
  });

  it("never shows another shop's venue photos, even if the venue id points there", async () => {
    const db = new SqliteD1('migrations'); databases.push(db);
    seedIdentity(db, { userId: 'host', accountId: 'shop' });
    seedIdentity(db, { userId: 'other', accountId: 'other-shop' });
    db.sqlite.exec(`
      UPDATE accounts SET public_enabled = 1, status = 'active' WHERE id = 'shop';
      INSERT INTO venues (id, account_id, name, address, photos)
      VALUES ('their-room', 'other-shop', 'Their room', 'Elsewhere 1', '["https://img.example/their-door.jpg"]');
      INSERT INTO events (id, account_id, slug, title, event_date, status, public_visibility, total_capacity, venue_id)
      VALUES ('sit', 'shop', 'courtyard', 'Tea in the courtyard', '2026-12-01T18:00', 'active', 'public', 8, 'their-room');
    `);
    const response = await worker.fetch(new Request('https://app.test/api/events/courtyard/public'),
      { DB: db } as never, { waitUntil: () => undefined } as never);
    expect(response.status).toBe(200);
    expect(await response.text()).not.toContain('their-door');
  });
});

// No public attendee lists: first names at a table are for the others at it.
describe('the first names at a table', () => {
  const seed = () => {
    const db = new SqliteD1('migrations'); databases.push(db);
    seedIdentity(db, { userId: 'host', accountId: 'shop' });
    db.sqlite.exec(`
      UPDATE accounts SET public_enabled = 1, status = 'active' WHERE id = 'shop';
      INSERT INTO events (id, account_id, slug, title, event_date, status, public_visibility, total_capacity)
      VALUES ('sit', 'shop', 'courtyard', 'Tea in the courtyard', '2026-12-01T18:00', 'active', 'unlisted', 8);
      INSERT INTO event_attendees (id, event_id, account_id, full_name, status, magic_token, show_in_guest_list)
      VALUES ('a1', 'sit', 'shop', 'Wira Walker', 'confirmed', 'seat-wira', 1),
             ('a2', 'sit', 'shop', 'Sari Asked', 'requested', 'seat-sari', 1);
    `);
    return db;
  };
  const names = async (db: SqliteD1, query = '') => {
    const response = await worker.fetch(new Request(`https://app.test/api/events/courtyard/public${query}`),
      { DB: db } as never, { waitUntil: () => undefined } as never);
    expect(response.status).toBe(200);
    return (await response.json() as { confirmed_names: string[] }).confirmed_names;
  };

  it('are not in the answer anyone with the link gets', async () => {
    expect(await names(seed())).toEqual([]);
  });

  it('are not given for a seat still waiting on the host, or a made-up one', async () => {
    const db = seed();
    expect(await names(db, '?seat=seat-sari')).toEqual([]);
    expect(await names(db, '?seat=nobody')).toEqual([]);
  });

  it('are given to a guest with a confirmed seat at this table', async () => {
    expect(await names(seed(), '?seat=seat-wira')).toEqual(['Wira']);
  });
});

// A finished table's link keeps opening: its guests return to it from Your sits.
describe('a table its host has finished', () => {
  const answer = async (lifecycle: string) => {
    const db = new SqliteD1('migrations'); databases.push(db);
    seedIdentity(db, { userId: 'host', accountId: 'shop' });
    db.sqlite.exec(`
      UPDATE accounts SET public_enabled = 1, status = 'active' WHERE id = 'shop';
      INSERT INTO events (id, account_id, slug, title, event_date, status, lifecycle_status, public_visibility, total_capacity, address_text)
      VALUES ('sit', 'shop', 'courtyard', 'Tea in the courtyard', '2026-12-01T18:00', 'closed', '${lifecycle}', 'unlisted', 8, 'Jalan Rahasia 7');
    `);
    return worker.fetch(new Request('https://app.test/api/events/courtyard/public'),
      { DB: db } as never, { waitUntil: () => undefined } as never);
  };

  it('still answers at its own link, as closed, with no address', async () => {
    const response = await answer('completed');
    expect(response.status).toBe(200);
    const text = await response.text();
    expect(JSON.parse(text)).toMatchObject({ title: 'Tea in the courtyard', status: 'closed', recap_published: false });
    expect(text).not.toContain('Jalan Rahasia');
  });

  it('stays gone when the host cancelled it', async () => {
    expect((await answer('cancelled')).status).toBe(404);
  });
});

// The pass shows the guest's own choice about their first name as it stands.
describe("a guest's pass", () => {
  it('carries whether their first name is shown to the others at the table', async () => {
    const db = new SqliteD1('migrations'); databases.push(db);
    seedIdentity(db, { userId: 'host', accountId: 'shop' });
    db.sqlite.exec(`
      UPDATE accounts SET public_enabled = 1, status = 'active' WHERE id = 'shop';
      INSERT INTO events (id, account_id, slug, title, event_date, status, lifecycle_status, public_visibility, total_capacity)
      VALUES ('sit', 'shop', 'courtyard', 'Tea in the courtyard', '2099-12-01T18:00', 'active', 'published', 'unlisted', 8);
      INSERT INTO event_attendees (id, event_id, account_id, full_name, status, magic_token, show_in_guest_list)
      VALUES ('a1', 'sit', 'shop', 'Wira Walker', 'confirmed', 'seat-wira', 1),
             ('a2', 'sit', 'shop', 'Sari Quiet', 'confirmed', 'seat-sari', 0);
    `);
    const shown = async (token: string) => {
      const response = await worker.fetch(new Request(`https://app.test/api/rsvp/${token}`),
        { DB: db } as never, { waitUntil: () => undefined } as never);
      expect(response.status).toBe(200);
      return (await response.json() as { attendee: { show_in_guest_list: number } }).attendee.show_in_guest_list;
    };
    expect(await shown('seat-wira')).toBe(1);
    expect(await shown('seat-sari')).toBe(0);
  });
});
