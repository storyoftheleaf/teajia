import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from '../src/index';
import { SqliteD1, seedIdentity, signedToken } from './helpers/sqliteD1';

/*
 * A team invite is a link the shop passes on by hand, so opening it does not
 * show who reads the invited address. Accepting asks for a code sent there. A
 * link the site mailed itself has already shown that and asks for nothing more.
 */

const SECRET = 'invite-secret';
const databases: SqliteD1[] = [];
afterEach(() => { while (databases.length) databases.pop()!.close(); vi.unstubAllGlobals(); });

function setup(source: 'schema' | 'migrations' = 'schema') {
  const db = new SqliteD1(source);
  databases.push(db);
  seedIdentity(db, { userId: 'owner', accountId: 'acc', role: 'owner', platformRole: 'platform_owner' });
  const mail: Array<{ to: string | string[]; subject: string; html: string }> = [];
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
    mail.push(JSON.parse(String(init.body)));
    return new Response(JSON.stringify({ id: 'email' }), { status: 200 });
  }));
  let ip = 0;
  const call = async (path: string, method: string, body?: unknown, signedIn = false) => {
    const token = signedIn && await signedToken(SECRET, { sub: 'owner', email: 'owner@test.dev', name: 'owner', active_account_id: 'acc', platform_role: 'platform_owner' });
    const response = await worker.fetch(new Request(`https://worker.test${path}`, {
      method, headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': `inv-${++ip}`, ...(token ? { Authorization: `Bearer ${token}`, 'X-Teajia-Account': 'acc' } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }), { DB: db, JWT_SECRET: SECRET, RESEND_API_KEY: 'k', SENDER_EMAIL: 'hello@teajia.test', APP_URL: 'https://www.teajia.com', VERIFY_LIMITER: { limit: async () => ({ success: true }) } } as any, { waitUntil() {}, passThroughOnException() {} } as any);
    return { status: response.status, body: await response.json() as any };
  };
  const person = (email: string) => db.sqlite.prepare('SELECT id, email_verified_at FROM users WHERE email = ?').get(email) as any;
  return { db, call, mail, person };
}
const codeIn = (html: string) => html.replace(/<style[\s\S]*?<\/style>|<[^>]+>/g, ' ').match(/\b\d{6}\b/)![0];

describe('accepting a team invite', () => {
  it('needs the code sent to the invited address, and only then opens the account', async () => {
    const { call, mail, person } = setup();
    const invited = await call('/api/accounts/acc/members', 'POST', { email: 'mei@example.test', role: 'staff' }, true);
    expect(invited.status, JSON.stringify(invited.body)).toBe(201);
    const token = invited.body.invite_link.split('/invite/')[1];
    const accept = (extra = {}) => call('/api/auth/reset-password', 'POST', { token, newPassword: 'a long new password', ...extra });

    const asked = await accept();
    expect([asked.status, asked.body.code]).toEqual([403, 'email_code_required']);
    expect((await accept({ email_code: '000000' })).status).toBe(400);
    expect(person('mei@example.test').email_verified_at).toBeNull();

    await call('/api/verify/request', 'POST', { contact: 'mei@example.test', method: 'email', purpose: 'signin' });
    expect(mail.at(-1)?.to).toEqual(['mei@example.test']);
    const done = await accept({ email_code: codeIn(mail.at(-1)!.html) });
    expect(done.status, JSON.stringify(done.body)).toBe(200);
    expect(person('mei@example.test').email_verified_at).toBeTruthy();
    expect((await call('/api/auth/login', 'POST', { identifier: 'mei@example.test', password: 'a long new password' })).status).toBe(200);
  });

  it('asks for no code from a link the site mailed to the person', async () => {
    const { db, call, mail, person } = setup();
    seedIdentity(db, { userId: 'lin', accountId: 'acc', role: 'staff' });
    await call('/api/auth/forgot-password', 'POST', { email: 'lin@test.dev' });
    const token = mail.at(-1)!.html.match(/reset-password\?token=([0-9a-z-]+)/)![1];
    expect((await call('/api/auth/reset-password', 'POST', { token, newPassword: 'a long new password' })).status).toBe(200);
    expect(person('lin@test.dev').email_verified_at).toBeTruthy();
  });
});

describe('deleting a person', () => {
  it('says why when a record still names them', async () => {
    const { db, call, person } = setup('migrations');
    seedIdentity(db, { userId: 'lin', accountId: 'acc', role: 'staff' });
    db.sqlite.prepare("INSERT INTO invoices (id, invoice_number, customer_name, status, account_id) VALUES ('i','T1','Mei','Pending','acc')").run();
    db.sqlite.prepare("INSERT INTO invoice_payments (id, invoice_id, account_id, amount_usd, status, claimed_by, confirmed_by_user_id) VALUES ('p','i','acc',5,'confirmed','operator','lin')").run();
    const gone = await call('/api/admin/users/lin', 'DELETE', undefined, true);
    expect([gone.status, gone.body.code]).toEqual([409, 'identity_still_referenced']);
    expect(person('lin@test.dev')).toBeTruthy();
  });
});
