import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from '../src/index';
import { SqliteD1, seedIdentity, signedToken } from './helpers/sqliteD1';

/**
 * Found 2026-12-16 in the sign-in audit. Changing a password ended the
 * session that made the change, so the page said "changed" and the next tap
 * signed the person out. A reset link asked for with a capital letter in the
 * address was never sent. Links asked for earlier kept working after a reset
 * or a change. And the form could send one person a link every few seconds.
 */

const secret = 'password-secret';
const PASSWORD = 'correct horse battery';
const RESEND = { RESEND_API_KEY: 'resend-key', SENDER_EMAIL: 'hello@teajia.test' };

async function pbkdf2(password: string): Promise<string> {
  const salt = new Uint8Array(16).fill(7);
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 1000, hash: 'SHA-256' }, key, 256);
  const hex = (bytes: Uint8Array) => [...bytes].map(b => b.toString(16).padStart(2, '0')).join('');
  return `pbkdf2:1000:${hex(salt)}:${hex(new Uint8Array(bits))}`;
}

let ip = 0;
async function setup() {
  const db = new SqliteD1();
  seedIdentity(db, { userId: 'tia', accountId: 'acc-shop' });
  db.sqlite.prepare(`UPDATE users SET email = 'tia@example.test', password_hash = ?, email_verified_at = datetime('now') WHERE id = 'tia'`).run(await pbkdf2(PASSWORD));
  const mail: Array<{ to: string; html: string }> = [];
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
    mail.push(JSON.parse(String(init.body)));
    return new Response(JSON.stringify({ id: 'email-1' }), { status: 200 });
  }));
  const call = async (path: string, method: string, body: unknown, token?: string) => {
    const response = await worker.fetch(new Request(`https://worker.test${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': `pw-${++ip}`, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    }), { DB: db, JWT_SECRET: secret, ...RESEND } as any);
    return { status: response.status, body: await response.json() as any };
  };
  const linkToken = (index: number) => mail[index].html.match(/reset-password\?token=([0-9a-f]+)/)![1];
  return { db, call, mail, linkToken };
}

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('changing a password', () => {
  it('keeps the person who changed it signed in and ends every other session', async () => {
    const { call } = await setup();
    const before = await signedToken(secret, { sub: 'tia', email: 'tia@example.test', session_version: 0 });
    const changed = await call('/api/auth/change-password', 'PUT', { currentPassword: PASSWORD, newPassword: 'a new long password' }, before);
    expect(changed.status).toBe(200);
    expect((await call('/api/auth/verify-password', 'POST', { password: 'a new long password' }, changed.body.token)).status).toBe(200);
    expect((await call('/api/auth/verify-password', 'POST', { password: 'a new long password' }, before)).status).toBe(401);
  });

  it('ends a reset link that was asked for before the change', async () => {
    const { call, linkToken } = await setup();
    await call('/api/auth/forgot-password', 'POST', { email: 'tia@example.test' });
    const before = await signedToken(secret, { sub: 'tia', email: 'tia@example.test', session_version: 0 });
    await call('/api/auth/change-password', 'PUT', { currentPassword: PASSWORD, newPassword: 'a new long password' }, before);
    const reset = await call('/api/auth/reset-password', 'POST', { token: linkToken(0), newPassword: 'someone else chose this' });
    expect(reset.status).toBe(400);
  });
});

describe('asking for a reset link', () => {
  it('finds the account however the address was typed', async () => {
    const { call, mail } = await setup();
    const asked = await call('/api/auth/forgot-password', 'POST', { email: ' Tia@Example.test ' });
    expect(asked.status).toBe(200);
    expect(mail).toHaveLength(1);
    expect(mail[0].to).toBe('tia@example.test');
  });

  it('sends one person three links an hour and no more, and answers the same either way', async () => {
    const { call, mail } = await setup();
    const answers = [];
    for (let asked = 0; asked < 5; asked++) answers.push(await call('/api/auth/forgot-password', 'POST', { email: 'tia@example.test' }));
    expect(mail).toHaveLength(3);
    expect(new Set(answers.map(answer => JSON.stringify(answer))).size).toBe(1);
  });

  it('ends the other links once one of them has been used', async () => {
    const { call, linkToken } = await setup();
    await call('/api/auth/forgot-password', 'POST', { email: 'tia@example.test' });
    await call('/api/auth/forgot-password', 'POST', { email: 'tia@example.test' });
    expect((await call('/api/auth/reset-password', 'POST', { token: linkToken(1), newPassword: 'my own new password' })).status).toBe(200);
    expect((await call('/api/auth/reset-password', 'POST', { token: linkToken(0), newPassword: 'someone else chose this' })).status).toBe(400);
    expect((await call('/api/auth/login', 'POST', { identifier: 'tia@example.test', password: 'my own new password' })).status).toBe(200);
  });
});
