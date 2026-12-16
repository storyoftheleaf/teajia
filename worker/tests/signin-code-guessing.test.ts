import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from '../src/index';
import { SqliteD1 } from './helpers/sqliteD1';

/**
 * An emailed code is six digits, so it is only as strong as the number of
 * guesses anyone gets at it. Found 2026-12-16: the three-guess limit was read,
 * then the code compared, then the count written, so guesses sent together
 * were all compared; and one address could be sent a fresh code every minute
 * all day, three more guesses each time.
 */

const limiter = { limit: async () => ({ success: true }) };
let ip = 0;

async function post(db: SqliteD1, path: string, body: unknown) {
  const response = await worker.fetch(new Request(`https://worker.test${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': `guess-${++ip}` },
    body: JSON.stringify(body),
  }), { DB: db, JWT_SECRET: 'jwt-secret', VERIFY_LIMITER: limiter, DEV_RETURN_VERIFY_CODES: 'true' } as any);
  return { status: response.status, body: await response.json() as any };
}

const wrongCodes = (right: string, count: number) =>
  Array.from({ length: count }, (_, i) => String(100000 + i)).filter(code => code !== right);

afterEach(() => { vi.restoreAllMocks(); });

describe('guessing an emailed sign-in code', () => {
  it('compares three guesses and no more, even when thirty arrive together', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const db = new SqliteD1();
    const requested = await post(db, '/api/verify/request', { contact: 'tia@example.test', purpose: 'signin' });
    const right = requested.body.code as string;

    // Twenty-nine wrong guesses and then the right one, all in flight at once.
    const guesses = [...wrongCodes(right, 29), right];
    const answers = await Promise.all(guesses.map(code =>
      post(db, '/api/verify/confirm', { contact: 'tia@example.test', code, purpose: 'signin' })));

    expect(answers.filter(answer => answer.body.token)).toHaveLength(0);
    expect(answers.map(answer => answer.status).sort()).toEqual([...Array(29).fill(401), 429]);
    expect(db.sqlite.prepare('SELECT failed_attempts, consumed_at IS NOT NULL AS used FROM verification_challenges').get())
      .toEqual({ failed_attempts: 3, used: 1 });
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM users').get()).toEqual({ n: 0 });
  });

  it('still lets the right code in after two wrong ones, once', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const db = new SqliteD1();
    const requested = await post(db, '/api/verify/request', { contact: 'tia@example.test', purpose: 'signin' });
    const right = requested.body.code as string;
    for (const code of wrongCodes(right, 2)) {
      expect((await post(db, '/api/verify/confirm', { contact: 'tia@example.test', code, purpose: 'signin' })).status).toBe(401);
    }
    const first = await post(db, '/api/verify/confirm', { contact: 'tia@example.test', code: right, purpose: 'signin' });
    expect(first.status).toBe(200);
    expect(first.body.token).toEqual(expect.any(String));
    const again = await post(db, '/api/verify/confirm', { contact: 'tia@example.test', code: right, purpose: 'signin' });
    expect(again.status).toBe(401);
  });

  it('stops sending codes to one address after five in an hour, whoever asks', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const db = new SqliteD1();
    // Each request comes two minutes after the last, so the 60-second wait is not what refuses the sixth.
    const older = () => db.sqlite.exec(`UPDATE verification_challenges SET created_at = datetime(created_at, '-2 minutes')`);
    for (let sent = 0; sent < 5; sent++) {
      expect((await post(db, '/api/verify/request', { contact: 'tia@example.test', purpose: 'signin' })).status).toBe(202);
      older();
    }
    const sixth = await post(db, '/api/verify/request', { contact: 'tia@example.test', purpose: 'signin' });
    expect(sixth.status).toBe(429);
    expect(sixth.body).toMatchObject({ code: 'too_many_codes', retryable: false });
    expect(sixth.body.retry_after).toBeGreaterThan(60);
    expect(sixth.body.retry_after).toBeLessThanOrEqual(3600);
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM verification_challenges').get()).toEqual({ n: 5 });
    // Another address is not held up by it.
    expect((await post(db, '/api/verify/request', { contact: 'someone.else@example.test', purpose: 'signin' })).status).toBe(202);
    // An hour on, the address is sent codes again.
    db.sqlite.exec(`UPDATE verification_challenges SET created_at = datetime(created_at, '-61 minutes') WHERE contact_normalized = 'tia@example.test'`);
    expect((await post(db, '/api/verify/request', { contact: 'tia@example.test', purpose: 'signin' })).status).toBe(202);
  });

  it('stops at fifteen codes to one address in a day', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const db = new SqliteD1();
    for (let sent = 0; sent < 15; sent++) {
      expect((await post(db, '/api/verify/request', { contact: 'tia@example.test', purpose: 'signin' })).status).toBe(202);
      db.sqlite.exec(`UPDATE verification_challenges SET created_at = datetime(created_at, '-61 minutes')`);
    }
    const next = await post(db, '/api/verify/request', { contact: 'tia@example.test', purpose: 'signin' });
    expect(next.status).toBe(429);
    expect(next.body.code).toBe('too_many_codes');
  });
});

describe('guessing the code that finishes a password sign-up', () => {
  it('compares three guesses and no more for the browser that started the sign-up', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const db = new SqliteD1();
    const signup = await worker.fetch(new Request('https://worker.test/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': 'signup-burst' },
      body: JSON.stringify({ email: 'victim@example.test', password: 'a squatter chose this', name: 'Not Them' }),
    }), { DB: db, JWT_SECRET: 'jwt-secret', DEV_RETURN_VERIFY_CODES: 'true' } as any);
    const pending = await signup.json() as any;
    expect(signup.status).toBe(202);

    const guesses = [...wrongCodes(pending.verification_code, 29), pending.verification_code];
    const answers = await Promise.all(guesses.map(code =>
      post(db, '/api/auth/signup/verify', { email: 'victim@example.test', code, signup_token: pending.signup_token })));

    expect(answers.filter(answer => answer.body.token)).toHaveLength(0);
    expect(answers.every(answer => answer.status === 401)).toBe(true);
    expect(db.sqlite.prepare('SELECT email_verified_at FROM users').get()).toEqual({ email_verified_at: null });
  });
});
