// How a gathering runs (Adrian, 2026-12-13): to a timetable or in free flow,
// with an optional time those pouring arrive by. The close is the table's
// end; a timetable's moments are the session's flow.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import worker from '../src/index';
import { readGatheringTiming } from '../src/gatheringTiming';
import { SqliteD1, seedIdentity, signedToken } from './helpers/sqliteD1';

const SECRET = 'gathering-timing-secret';
const allow = { limit: async () => ({ success: true }) };
let db: SqliteD1;

beforeEach(() => {
  db = new SqliteD1('migrations');
  seedIdentity(db, { userId: 'mei', accountId: 'mei-unused', publicEnabled: false });
  db.sqlite.prepare('UPDATE users SET name = ?, host_approved_at = ? WHERE id = ?').run('Mei', '2026-11-26T00:00:00Z', 'mei');
  db.sqlite.prepare(`INSERT INTO accounts (id, slug, name, kind, status, public_enabled, owner_user_id,
      personal_inventory_user_id, host_approved_at) VALUES ('mei-home', 'mei-home', 'Mei chest', 'master', 'active', 0, 'mei', 'mei', '2026-11-26T00:00:00Z')`).run();
  db.sqlite.prepare(`INSERT INTO account_members (account_id, user_id, role, status) VALUES ('mei-home', 'mei', 'owner', 'active')`).run();
});
afterEach(() => db.close());

async function call(path: string, init: { method?: string; body?: unknown; signedOut?: boolean } = {}) {
  const headers = new Headers({ 'CF-Connecting-IP': '203.0.113.9' });
  if (!init.signedOut) {
    headers.set('Authorization', `Bearer ${await signedToken(SECRET, {
      sub: 'mei', name: 'Mei', email: 'mei@test.dev', active_account_id: 'mei-home', role: 'user',
    })}`);
  }
  if (init.body !== undefined) headers.set('Content-Type', 'application/json');
  return worker.fetch(new Request(`https://worker.test${path}`, {
    method: init.method ?? 'GET', headers, body: init.body === undefined ? undefined : JSON.stringify(init.body),
  }), {
    DB: db, JWT_SECRET: SECRET, APP_URL: 'https://hosts.test', FEW_HOSTS_OPEN: 'true',
    RSVP_LIMITER: allow, PUBLIC_MCP_LIMITER: allow, PROVIDER_LIMITER: allow, INQUIRY_LIMITER: allow,
  } as never, { waitUntil: () => undefined } as never);
}

const day = () => new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
const row = (id: string) => db.sqlite.prepare('SELECT timing_kind, pourers_by, event_end_date, session_flow FROM events WHERE id = ?').get(id) as Record<string, string | null>;

describe('how a gathering runs', () => {
  it('keeps a timetable as the session flow, with the close and when pourers arrive', async () => {
    const made = await call('/api/me/tables', { method: 'POST', body: {
      date: day(), time: '15:30', timezone: 'UTC', door: 'request', name: 'Winter teas',
      timing: { kind: 'timetable', until: '19:00', pourers_by: '14:45', moments: [
        { at: '16:00', words: 'First teas' }, { at: '15:30', words: 'Arrive and settle' },
      ] },
    } });
    expect(made.status, await made.clone().text()).toBe(201);
    const { id, slug } = await made.json();
    const saved = row(id);
    expect(saved).toMatchObject({ timing_kind: 'timetable', pourers_by: '14:45', event_end_date: `${day()}T19:00:00.000Z` });
    expect(JSON.parse(saved.session_flow!)).toEqual([
      { at: '15:30', title: 'Arrive and settle', duration_minutes: 30 },
      { at: '16:00', title: 'First teas', duration_minutes: 180 },
    ]);
    const page = await (await call(`/api/events/${slug}/public`, { signedOut: true })).json();
    expect(page).toMatchObject({ timing_kind: 'timetable', pourers_by: '14:45' });
  });

  it('free flow is a window and nothing more, and can be changed later', async () => {
    const { id } = await (await call('/api/me/tables', { method: 'POST', body: {
      date: day(), time: '15:00', timezone: 'UTC', timing: { kind: 'free_flow', until: '20:00' },
    } })).json();
    expect(row(id)).toMatchObject({ timing_kind: 'free_flow', pourers_by: null, session_flow: null });
    const changed = await call(`/api/me/tables/${id}/timing`, { method: 'PUT', body: { timing: { kind: 'free_flow', until: '18:00', pourers_by: '14:30' } } });
    expect(changed.status, await changed.clone().text()).toBe(200);
    expect(row(id)).toMatchObject({ pourers_by: '14:30', event_end_date: `${day()}T18:00:00.000Z` });
    const mine = await (await call(`/api/me/tables/${id}`)).json();
    expect(mine.table).toMatchObject({ timing_kind: 'free_flow', pourers_by: '14:30' });
  });

  it('a table can simply end, with no plan (Adrian, 2026-12-15)', async () => {
    const { id, slug } = await (await call('/api/me/tables', { method: 'POST', body: {
      date: day(), time: '16:00', timezone: 'UTC', timing: { until: '18:00', pourers_by: '15:30' },
    } })).json();
    expect(row(id)).toMatchObject({ timing_kind: null, pourers_by: '15:30', session_flow: null, event_end_date: `${day()}T18:00:00.000Z` });
    const page = await (await call(`/api/events/${slug}/public`, { signedOut: true })).json();
    expect(page).toMatchObject({ timing_kind: null });
    expect(readGatheringTiming({ kind: null, until: '15:00' }, '16:00')).toMatchObject({ refused: { code: 'gathering_timing_until' } });
  });

  it('a table made without timing says nothing of it', async () => {
    const { id } = await (await call('/api/me/tables', { method: 'POST', body: { date: day(), time: '15:00', timezone: 'UTC' } })).json();
    expect(row(id)).toMatchObject({ timing_kind: null, pourers_by: null });
  });

  it('refuses a close before the start, pourers after it, and a moment outside the window', () => {
    expect(readGatheringTiming({ kind: 'free_flow', until: '14:00' }, '15:00')).toMatchObject({ refused: { code: 'gathering_timing_until' } });
    expect(readGatheringTiming({ kind: 'free_flow', until: '18:00', pourers_by: '15:30' }, '15:00')).toMatchObject({ refused: { code: 'gathering_timing_pourers' } });
    expect(readGatheringTiming({ kind: 'timetable', until: '18:00', moments: [{ at: '19:00', words: 'Late' }] }, '15:00'))
      .toMatchObject({ refused: { code: 'gathering_timing_moments' } });
    expect(readGatheringTiming({ kind: 'sometime', until: '18:00' }, '15:00')).toMatchObject({ refused: { code: 'gathering_timing_kind' } });
  });
});
