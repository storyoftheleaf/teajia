// The iPhone app's alerts: a phone signs up for whoever is signed in, and the
// five-minute tick pushes what is new right away, nothing from before the
// phone signed up and nothing while the person sits.
import { afterEach, beforeEach, expect, it } from 'vitest';
import { pushDeviceRoutes } from '../src/pushDevices';
import { sendNeedsYouMail, type Push } from '../src/needsYouMail';
import { SqliteD1, seedIdentity } from './helpers/sqliteD1';

let db: SqliteD1;
const [[, , save], [, , forget]] = pushDeviceRoutes<{ DB: D1Database }>({
  requireUser: async request => {
    const userId = request.headers.get('Test-User');
    return userId ? { userId } : { error: new Response(null, { status: 401 }) };
  },
});
const TOKEN = 'ab'.repeat(32);
const env = () => ({ DB: db as unknown as D1Database });
const signUp = (user: string, token = TOKEN) => save(new Request('https://t.test/api/me/push-devices', {
  method: 'POST', headers: { 'Test-User': user, 'Content-Type': 'application/json' }, body: JSON.stringify({ token }),
}), env(), {});
let pushes: Array<{ token: string; body: string }>;
const push: Push = async (device, note) => { pushes.push({ token: device.token, body: note.body }); return 'sent'; };
const tick = (at: string) => sendNeedsYouMail(db as never, async () => true, 'https://t.test', new Date(at), push);

beforeEach(() => {
  db = new SqliteD1('migrations');
  seedIdentity(db, { userId: 'cy', accountId: 'cy-home', publicEnabled: false });
  pushes = [];
  db.exec(`INSERT INTO events (id, account_id, slug, title, event_date, lifecycle_status, host_user_id)
             VALUES ('dusk', 'cy-home', 'dusk', 'Dusk', '2026-12-20', 'published', 'cy');`);
});
afterEach(() => db.close());

it('keeps a phone only for a signed-in person with a real token', async () => {
  expect((await save(new Request('https://t.test/x', { method: 'POST', body: '{}' }), env(), {})).status).toBe(401);
  const bad = await save(new Request('https://t.test/x', { method: 'POST', headers: { 'Test-User': 'cy' }, body: JSON.stringify({ token: 'nope' }) }), env(), {});
  expect(bad.status).toBe(400);
  expect((await signUp('cy')).status).toBe(200);
  expect(db.sqlite.prepare('SELECT user_id FROM push_devices').all()).toEqual([{ user_id: 'cy' }]);
  await forget(new Request('https://t.test/x', { method: 'DELETE', headers: { 'Test-User': 'cy' } }), env(), { token: TOKEN });
  expect(db.sqlite.prepare('SELECT count(*) AS n FROM push_devices').get()).toEqual({ n: 0 });
});

it('pushes a new ask right away, once, and never what waited before the phone signed up', async () => {
  db.exec(`INSERT INTO event_attendees (id, account_id, event_id, full_name, magic_token, status) VALUES ('old', 'cy-home', 'dusk', 'Lin', 't0', 'requested');`);
  await tick('2026-12-15T09:00:00Z');
  db.exec(`UPDATE needs_you_seen SET first_seen_at = '2026-12-15 09:00:00'`);
  await signUp('cy');
  db.exec(`UPDATE push_devices SET created_at = '2026-12-15 09:30:00'`);
  db.exec(`INSERT INTO event_attendees (id, account_id, event_id, full_name, magic_token, status) VALUES ('new', 'cy-home', 'dusk', 'Mei', 't1', 'requested');`);
  await tick('2026-12-15T10:00:00Z');
  expect(pushes).toEqual([{ token: TOKEN, body: 'Someone asks for a seat at Dusk.' }]);
  await tick('2026-12-15T10:05:00Z');
  expect(pushes, 'once').toHaveLength(1);
});

it('signs to Apple with the .p8 key and forgets a phone Apple no longer knows', async () => {
  const { sendApns } = await import('../src/apnsPush');
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']) as CryptoKeyPair;
  const der = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey));
  const p8 = `-----BEGIN PRIVATE KEY-----\n${btoa(String.fromCharCode(...der))}\n-----END PRIVATE KEY-----`;
  const keys = { APNS_KEY_P8: p8, APNS_KEY_ID: 'KID1', APNS_TEAM_ID: 'TEAM1', APNS_TOPIC: 'com.teajia.iphonepreview' };
  const seen: Array<{ url: string; headers: Record<string, string> }> = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    seen.push({ url, headers: init.headers as Record<string, string> });
    return seen.length === 1 ? new Response(null, { status: 200 }) : Response.json({ reason: 'Unregistered' }, { status: 410 });
  }) as typeof fetch;
  try {
    const note = { title: 'Teajia', body: 'x', path: '/account' };
    expect(await sendApns(keys, { token: TOKEN, environment: 'production' }, note)).toBe('sent');
    expect(await sendApns(keys, { token: TOKEN, environment: 'sandbox' }, note)).toBe('gone');
    expect(await sendApns({}, { token: TOKEN, environment: 'production' }, note), 'no key, no push').toBe('failed');
  } finally { globalThis.fetch = realFetch; }
  expect(seen[0].url).toBe(`https://api.push.apple.com/3/device/${TOKEN}`);
  expect(seen[1].url).toContain('api.sandbox.push.apple.com');
  const [head, claims, signature] = seen[0].headers.authorization.replace('bearer ', '').split('.');
  const decode = (part: string) => Uint8Array.from(atob(part.replace(/-/g, '+').replace(/_/g, '/')), ch => ch.charCodeAt(0));
  expect(JSON.parse(new TextDecoder().decode(decode(head)))).toEqual({ alg: 'ES256', kid: 'KID1' });
  expect(JSON.parse(new TextDecoder().decode(decode(claims))).iss).toBe('TEAM1');
  expect(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pair.publicKey, decode(signature), new TextEncoder().encode(`${head}.${claims}`))).toBe(true);
  expect(seen[0].headers['apns-topic']).toBe('com.teajia.iphonepreview');
});
