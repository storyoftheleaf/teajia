import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from '../src/index';
import { SqliteD1, seedIdentity } from './helpers/sqliteD1';

/**
 * Adrian, 2026-12-16: "an old weak password on the site". The site used to
 * let anyone in as owner with one shared admin password (ADMIN_PASSWORD_HASH,
 * any username) and kept a dev "aaa" door. Both are gone: only a person's own
 * account signs in, and a new password must be hard to guess.
 */

const JWT_SECRET = 'jwt-secret';
const sha256 = async (s: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))]
  .map((b) => b.toString(16).padStart(2, '0')).join('');

let ip = 0;
const limiter = { limit: async () => ({ success: true }) };

async function post(db: unknown, path: string, body: unknown, env: Record<string, unknown> = {}) {
  const response = await worker.fetch(new Request(`https://worker.test${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': `shared-admin-${++ip}` },
    body: JSON.stringify(body),
  }), { DB: db, JWT_SECRET, VERIFY_LIMITER: limiter, ...env } as any);
  return { status: response.status, body: await response.json() as any };
}

afterEach(() => { vi.restoreAllMocks(); });

describe('no shared admin password', () => {
  it('refuses the old env admin password, whatever the username', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const db = new SqliteD1();
    seedIdentity(db, { userId: 'owner', accountId: 'acc-shop' });
    const env = { ADMIN_PASSWORD_HASH: await sha256('old shared one'), ENABLE_DEV_ADMIN: 'true' };
    for (const identifier of ['technicianofthesacred', 'anyone', 'aaa']) {
      const res = await post(db, '/api/auth/login', { identifier, password: 'old shared one' }, env);
      expect(res.status).toBe(401);
      expect(res.body.token).toBeUndefined();
    }
  });

  it('refuses a weak password at sign-up', async () => {
    const db = new SqliteD1();
    const res = await post(db, '/api/auth/signup', { email: 'new@teajia.test', password: 'password1' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('weak_password');
  });

  it('refuses a weak password on reset and keeps the link usable', async () => {
    const db = new SqliteD1();
    seedIdentity(db, { userId: 'owner', accountId: 'acc-shop' });
    db.sqlite.prepare(`UPDATE users SET email = 'owner@teajia.test', username = 'technicianofthesacred' WHERE id = 'owner'`).run();
    db.sqlite.prepare(`INSERT INTO password_reset_tokens (id, user_id, token, expires_at) VALUES ('proven-r1', 'owner', 'tok', datetime('now', '+1 hour'))`).run();
    const weak = await post(db, '/api/auth/reset-password', { token: 'tok', newPassword: 'technicianofthesacred' });
    expect(weak.status).toBe(400);
    expect(weak.body.code).toBe('weak_password');
    const good = await post(db, '/api/auth/reset-password', { token: 'tok', newPassword: 'quiet river oolong' });
    expect(good.status).toBe(200);
  });
});
