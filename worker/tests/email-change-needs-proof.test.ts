import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from '../src/index';
import { SqliteD1, seedIdentity, signedToken } from './helpers/sqliteD1';

/**
 * Found 2026-12-16: Settings let a signed-in person type any address as their
 * email and saved it, still marked proven, with a fresh session in that name.
 * The tasting journal and a seat are found by email, and the next Google or
 * code sign-in from the real owner of the address landed in the stranger's
 * account. A new address is now taken only with the code emailed to it.
 */

const secret = 'email-change-secret';
const limiter = { limit: async () => ({ success: true }) };

function setup() {
  const db = new SqliteD1();
  seedIdentity(db, { userId: 'mallory', accountId: 'acc-shop' });
  db.sqlite.exec(`UPDATE users SET email = 'mallory@example.test', email_verified_at = datetime('now') WHERE id = 'mallory'`);
  const env = { DB: db, JWT_SECRET: secret, VERIFY_LIMITER: limiter, DEV_RETURN_VERIFY_CODES: 'true' } as any;
  const call = async (path: string, method: string, body: unknown, token?: string) => {
    const response = await worker.fetch(new Request(`https://worker.test${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': 'email-change', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    }), env);
    return { status: response.status, body: await response.json() as any };
  };
  return { db, call };
}

const emailOf = (db: SqliteD1) => (db.sqlite.prepare("SELECT email FROM users WHERE id = 'mallory'").get() as { email: string }).email;

afterEach(() => { vi.restoreAllMocks(); });

describe('changing the email on an account', () => {
  it('refuses an address the person has not shown they can read', async () => {
    const { db, call } = setup();
    const token = await signedToken(secret, { sub: 'mallory', email: 'mallory@example.test', session_version: 0 });
    const bare = await call('/api/auth/profile', 'PUT', { email: 'victim@example.test' }, token);
    expect(bare.status).toBe(403);
    expect(bare.body.code).toBe('email_code_required');
    expect(bare.body).not.toHaveProperty('token');

    vi.spyOn(console, 'error').mockImplementation(() => {});
    const sent = await call('/api/verify/request', 'POST', { contact: 'victim@example.test', purpose: 'signin' });
    const wrong = String(sent.body.code) === '123456' ? '654321' : '123456';
    const guessed = await call('/api/auth/profile', 'PUT', { email: 'victim@example.test', email_code: wrong }, token);
    expect(guessed.status).toBe(400);
    expect(guessed.body.code).toBe('email_code_invalid');
    expect(emailOf(db)).toBe('mallory@example.test');
  });

  it('takes the new address with its code, and ends the sessions that carried the old one', async () => {
    const { db, call } = setup();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const token = await signedToken(secret, { sub: 'mallory', email: 'mallory@example.test', session_version: 0 });
    const sent = await call('/api/verify/request', 'POST', { contact: 'New.Address@example.test', purpose: 'signin' });
    const changed = await call('/api/auth/profile', 'PUT', { email: 'New.Address@example.test', email_code: sent.body.code }, token);
    expect(changed.status).toBe(200);
    expect(emailOf(db)).toBe('New.Address@example.test');
    expect(changed.body.user).not.toHaveProperty('platform_role');

    const withNew = await call('/api/auth/profile', 'PUT', { name: 'Mallory' }, changed.body.token);
    expect(withNew.status).toBe(200);
    const withOld = await call('/api/auth/profile', 'PUT', { name: 'Someone' }, token);
    expect(withOld.status).toBe(401);
    // The code was used up by the change: it does not also sign someone in.
    const replay = await call('/api/verify/confirm', 'POST', { contact: 'new.address@example.test', code: sent.body.code, purpose: 'signin' });
    expect(replay.status).toBe(401);
  });

  it('saves a name, or the same address retyped, without asking for a code', async () => {
    const { db, call } = setup();
    const token = await signedToken(secret, { sub: 'mallory', email: 'mallory@example.test', session_version: 0 });
    const saved = await call('/api/auth/profile', 'PUT', { name: 'Mallory M', email: 'Mallory@Example.test' }, token);
    expect(saved.status).toBe(200);
    expect(emailOf(db)).toBe('Mallory@Example.test');
  });
});
