import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from '../src/index';
import { SqliteD1, seedIdentity } from './helpers/sqliteD1';

/**
 * Both ways into the shop, driven against a real database.
 *
 * Reported 2026-09-28: the email code never arrived, and a password sign-in
 * showed a refused request followed by an accepted one. These pin what each
 * door must do on the FIRST request: a right password is let in once, a wrong
 * one is told so in words, a database that did not answer is not called a
 * wrong password, and a code is either really sent or the refusal says why.
 */

const JWT_SECRET = 'jwt-secret';
const PASSWORD = 'correct horse battery';

async function pbkdf2(password: string): Promise<string> {
  const salt = new Uint8Array(16).fill(7);
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 1000, hash: 'SHA-256' }, key, 256);
  const hex = (bytes: Uint8Array) => [...bytes].map(b => b.toString(16).padStart(2, '0')).join('');
  return `pbkdf2:1000:${hex(salt)}:${hex(new Uint8Array(bits))}`;
}

async function shopWithOwner() {
  const db = new SqliteD1();
  const { userId } = seedIdentity(db, { userId: 'owner', accountId: 'acc-shop' });
  db.sqlite.prepare(`UPDATE users SET email = ?, username = ?, password_hash = ?, email_verified_at = datetime('now') WHERE id = ?`)
    .run('owner@teajia.test', 'adrian', await pbkdf2(PASSWORD), userId);
  return db;
}

let ip = 0;
const limiter = { limit: async () => ({ success: true }) };

async function post(db: unknown, path: string, body: unknown, env: Record<string, unknown> = {}) {
  const response = await worker.fetch(new Request(`https://worker.test${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': `signin-${++ip}` },
    body: JSON.stringify(body),
  }), { DB: db, JWT_SECRET, VERIFY_LIMITER: limiter, ...env } as any);
  return { status: response.status, body: await response.json() as any };
}

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('the page asks "password first" before a code is sent', () => {
  const codes = (db: SqliteD1) => (db.sqlite.prepare('SELECT COUNT(*) AS n FROM verification_challenges').get() as { n: number }).n;

  it('tells an address that has a password so, and sends it no code', async () => {
    const db = await shopWithOwner();
    const asked = await post(db, '/api/verify/request', { contact: 'Owner@teajia.test', purpose: 'signin', password_first: true }, { DEV_RETURN_VERIFY_CODES: 'true' });
    expect(asked).toEqual({ status: 200, body: { success: true, password: true, retryable: true } });
    expect(codes(db)).toBe(0);
  });

  it('still sends the code when the person asks for it instead', async () => {
    const db = await shopWithOwner();
    const asked = await post(db, '/api/verify/request', { contact: 'owner@teajia.test', purpose: 'signin' }, { DEV_RETURN_VERIFY_CODES: 'true' });
    expect(asked.status).toBe(202);
    expect(asked.body.password).toBeUndefined();
    expect(codes(db)).toBe(1);
  });

  it('sends the code at once to an address with no password, or with no account', async () => {
    const db = await shopWithOwner();
    // An account made by an emailed code or by Google stores no password.
    db.sqlite.prepare("UPDATE users SET password_hash = '' WHERE id = 'owner'").run();
    for (const contact of ['owner@teajia.test', 'stranger@teajia.test']) {
      const asked = await post(db, '/api/verify/request', { contact, purpose: 'signin', password_first: true }, { DEV_RETURN_VERIFY_CODES: 'true' });
      expect(asked.status).toBe(202);
      expect(asked.body.password).toBeUndefined();
    }
    expect(codes(db)).toBe(2);
  });
});

describe('password sign-in', () => {
  it('lets the right password in on the first request, by email or by username', async () => {
    const db = await shopWithOwner();
    for (const identifier of ['owner@teajia.test', 'Adrian']) {
      const first = await post(db, '/api/auth/login', { identifier, password: PASSWORD });
      expect(first.status).toBe(200);
      expect(first.body).toMatchObject({ token: expect.any(String), user: { id: 'owner' } });
    }
  });

  it('refuses a wrong password in words, without saying which half was wrong', async () => {
    const db = await shopWithOwner();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const wrong = await post(db, '/api/auth/login', { identifier: 'owner@teajia.test', password: 'nope' });
    const nobody = await post(db, '/api/auth/login', { identifier: 'stranger@teajia.test', password: PASSWORD });
    expect(wrong).toEqual({
      status: 401,
      body: { error: 'That email or username and password do not match. Check both and try again.', code: 'invalid_credentials' },
    });
    expect(nobody).toEqual(wrong);
  });

  it('does not call a database that did not answer a wrong password', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const broken = { prepare: () => { throw new Error('D1_ERROR: network connection lost'); } };
    const result = await post(broken, '/api/auth/login', { identifier: 'owner@teajia.test', password: PASSWORD });
    expect(result.status).toBe(503);
    expect(result.body.code).toBe('signin_unavailable');
  });
});

describe('email code sign-in', () => {
  const RESEND = { RESEND_API_KEY: 'resend-key', SENDER_EMAIL: 'hello@teajia.test' };

  it('sends the code by email, and that code signs the owner in', async () => {
    const db = await shopWithOwner();
    const sent: any[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
      sent.push({ url, body: JSON.parse(String(init.body)) });
      return new Response(JSON.stringify({ id: 'email-1' }), { status: 200 });
    }));

    const requested = await post(db, '/api/verify/request', { contact: 'Owner@Teajia.test', purpose: 'signin', method: 'email' }, RESEND);
    expect(requested.status).toBe(202);
    expect(requested.body).not.toHaveProperty('code');
    expect(sent).toHaveLength(1);
    expect(sent[0].url).toBe('https://api.resend.com/emails');
    expect(sent[0].body).toMatchObject({ to: ['owner@teajia.test'], subject: 'Your Teajia sign-in code' });
    const code = sent[0].body.html.match(/<strong>(\d{6})<\/strong>/)[1];

    const confirmed = await post(db, '/api/verify/confirm', { contact: 'owner@teajia.test', code, purpose: 'signin' });
    expect(confirmed.status).toBe(200);
    expect(confirmed.body).toMatchObject({ token: expect.any(String), user: { id: 'owner' } });
  });

  it('says plainly that email is not switched on, and keeps no code it never sent', async () => {
    const db = await shopWithOwner();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const refused = await post(db, '/api/verify/request', { contact: 'owner@teajia.test', purpose: 'signin', method: 'email' });
    expect(refused).toEqual({
      status: 503,
      body: { error: 'Email codes are not switched on yet, so no code was sent.', code: 'email_not_configured', retryable: false },
    });
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM verification_challenges').get()).toEqual({ n: 0 });
  });

  it('tells a provider outage apart from a refusal, and only offers a retry for the outage', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 503 })));
    const outage = await post(await shopWithOwner(), '/api/verify/request', { contact: 'owner@teajia.test', purpose: 'signin' }, RESEND);
    expect(outage.body).toMatchObject({ code: 'email_unavailable', retryable: true });

    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 403 })));
    const refused = await post(await shopWithOwner(), '/api/verify/request', { contact: 'owner@teajia.test', purpose: 'signin' }, RESEND);
    expect(refused.body).toMatchObject({ code: 'email_rejected', retryable: false });
  });

  it('lets a local sandbox with no email provider walk the whole sign-in when codes are echoed', async () => {
    const db = await shopWithOwner();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const requested = await post(db, '/api/verify/request', { contact: 'owner@teajia.test', purpose: 'signin' }, { DEV_RETURN_VERIFY_CODES: 'true' });
    expect(requested.status).toBe(202);
    const confirmed = await post(db, '/api/verify/confirm', { contact: 'owner@teajia.test', code: requested.body.code, purpose: 'signin' });
    expect(confirmed.status).toBe(200);
    expect(confirmed.body.user.id).toBe('owner');
  });

  it('makes the account when the code went to an address that has none, so a newcomer never meets "invalid"', async () => {
    const db = await shopWithOwner();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const requested = await post(db, '/api/verify/request', { contact: 'Tia@Example.test', purpose: 'signin' }, { DEV_RETURN_VERIFY_CODES: 'true' });
    expect(requested.status).toBe(202);
    const confirmed = await post(db, '/api/verify/confirm', { contact: 'tia@example.test', code: requested.body.code, purpose: 'signin' });
    expect(confirmed.status).toBe(200);
    expect(confirmed.body).toMatchObject({ token: expect.any(String), user: { email: 'tia@example.test' } });
    const row = db.sqlite.prepare('SELECT email, email_verified_at, password_hash FROM users WHERE lower(email) = ?').get('tia@example.test') as Record<string, unknown>;
    expect(row).toMatchObject({ email: 'tia@example.test', password_hash: '' });
    expect(row.email_verified_at).toBeTruthy();
    // Signing in again with a new code finds the same account, never a second one.
    const again = await post(db, '/api/verify/request', { contact: 'tia@example.test', purpose: 'signin' }, { DEV_RETURN_VERIFY_CODES: 'true' });
    expect(again.status).toBe(429); // the 60-second wait applies to the newcomer too
    expect(again.body.retry_after).toBeGreaterThan(0);
    expect(again.body.retry_after).toBeLessThanOrEqual(60);
    expect(again.body.error).toMatch(/^Please wait \d+ seconds? before requesting another code$/);
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM users WHERE lower(email) = ?').get('tia@example.test')).toEqual({ n: 1 });
  });

  it('never takes over an unfinished sign-up someone else started for that address', async () => {
    const db = await shopWithOwner();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    db.sqlite.prepare(`INSERT INTO users (id, email, name, password_hash, role) VALUES ('half', 'half@example.test', '', 'x', 'user')`).run();
    const requested = await post(db, '/api/verify/request', { contact: 'half@example.test', purpose: 'signin' }, { DEV_RETURN_VERIFY_CODES: 'true' });
    const confirmed = await post(db, '/api/verify/confirm', { contact: 'half@example.test', code: requested.body.code, purpose: 'signin' });
    expect(confirmed.status).toBe(403);
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM users WHERE lower(email) = ?').get('half@example.test')).toEqual({ n: 1 });
  });
});
