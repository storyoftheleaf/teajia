import { expect, test, type Page } from './fixtures';

const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
const memberships = [{ account_id: 'fixture-shop', account_name: 'Fixture Shop', role: 'owner', bundles: ['gather'] }];
const token = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({
  sub: 'fixture-host', email: 'host@test.invalid', role: 'owner', active_account_id: 'fixture-shop', memberships,
  exp: Math.floor(Date.now() / 1000) + 86400,
})}.fixture-signature`;

async function install(page: Page, origin: string) {
  let payload: Record<string, unknown> | undefined;
  await page.addInitScript(jwt => localStorage.setItem('teajia_token', jwt), token);
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    const path = url.pathname;
    if (!path.startsWith('/api/')) return route.continue();
    if (path === '/api/admin/events') return route.fulfill({ json: [{
      id: 'rsvp-event', account_id: 'fixture-shop', title: 'Saturday Tea Table', slug: 'saturday-tea',
      event_date: '2026-11-19T10:00:00Z', status: 'active', lifecycle_status: 'published',
    }] });
    if (path === '/api/products') return route.fulfill({ json: [{
      id: 'fixture-tea', product_name: 'Fixture Oolong', type: 'Oolong', stock_grams: 200,
    }] });
    const session = {
      id: 'structured-fixture', title: 'Fixture tasting', status: 'active', created_by_user_id: 'fixture-host',
      event_id: payload?.event_id ?? null, event_title: payload?.event_id ? 'Saturday Tea Table' : null,
    };
    if (path === '/api/sessions' && route.request().method() === 'POST') {
      payload = route.request().postDataJSON();
      return route.fulfill({ status: 201, json: { session: { id: 'structured-fixture' } } });
    }
    if (path === '/api/sessions/structured-fixture') return route.fulfill({ json: { session } });
    if (path === '/api/sessions/structured-fixture/host-live') return route.fulfill({ json: { session, teas: [], members: [], verdicts: [], progress: [] } });
    if (path === '/api/auth/join-code/issue') return route.fulfill({ json: { code: '088842', expires_at: '2099-01-01' } });
    return route.fulfill({ json: [] });
  });
  return () => payload;
}

async function chooseTea(page: Page) {
  await page.getByRole('button', { name: 'Choose teas', exact: true }).click();
  const picker = page.getByRole('dialog', { name: 'Teas to taste' });
  await picker.getByRole('button', { name: 'Add Fixture Oolong', exact: true }).click();
  await expect(picker.getByRole('button', { name: 'Take Fixture Oolong off' })).toHaveAttribute('aria-pressed', 'true');
  await picker.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(picker).toHaveCount(0);
}

test('a missing digit stays missing and sign-in returns to the complete invitation', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const origin = new URL(baseURL!).origin;
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname.startsWith('/api/')) return route.fulfill({ json: [] });
    return route.continue();
  });
  await page.goto('/join');
  const next = page.getByRole('button', { name: 'Continue', exact: true });
  const digit = (n: number) => page.getByLabel('Digit ' + n);
  await digit(6).fill('2');
  await expect(next).toBeDisabled();
  await digit(1).fill('088842');
  await expect(next).toBeEnabled();
  await digit(2).press('Backspace');
  await expect(next).toBeDisabled();
  await expect(digit(6)).toHaveValue('2');
  await digit(2).fill('8');
  await next.click();
  await page.getByRole('button', { name: /Already on Teajia/ }).click();
  await expect(page).toHaveURL(origin + '/signin?returnTo=%2Fjoin%2F088842');
});

test('an interrupted join keeps both fields for a keyboard retry', async ({ page, baseURL }) => {
  await install(page, new URL(baseURL!).origin);
  let joins = 0;
  await page.route('**/api/auth/join-code/redeem', route => {
    expect(route.request().postDataJSON()).toEqual({ code: '088842', first_name: 'Tea', email: 'host@test.invalid' });
    if (++joins === 1) return route.fulfill({ status: 503, json: { error: 'Private server detail' } });
    return route.fulfill({ json: { token, session_id: 'structured-fixture' } });
  });
  await page.goto('/join/088842');
  const email = page.getByRole('textbox', { name: /^Email/ });
  await page.getByLabel('First name').fill('Tea');
  await email.fill('host@test.invalid');
  await email.press('Enter');
  await expect(page.getByRole('alert')).toContainText('Couldn’t join');
  await expect(page.getByText('Private server detail')).toHaveCount(0);
  await expect(email).toHaveValue('host@test.invalid');
  await email.press('Enter');
  await expect(page.getByRole('button', { name: 'Enter the Tasting' })).toBeVisible();
  expect(joins).toBe(2);
});

test('a lost completion reply is checked before inviting a host to retry', async ({ page, baseURL }) => {
  await install(page, new URL(baseURL!).origin);
  let attempts = 0;
  await page.route('**/api/sessions/structured-fixture', route => route.fulfill({ json: {
    session: { id: 'structured-fixture', title: 'Summer tasting', status: attempts < 2 ? 'active' : 'completed' },
  } }));
  await page.route('**/api/sessions/structured-fixture/complete', route => {
    ++attempts;
    return route.fulfill({ status: 503, json: {} });
  });
  await page.goto('/admin/tasting-events/structured-fixture');
  await page.getByRole('button', { name: 'Complete tasting' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'End session' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Try again');
  await dialog.getByRole('button', { name: 'End session' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText('Completed', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy code', exact: true })).toHaveCount(0);
  expect(attempts).toBe(2);
});

test('the host can retry an invitation, see a failed copy and replace a code once', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 667, height: 320 });
  await install(page, new URL(baseURL!).origin);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => { throw new Error('Denied'); } } });
  });
  let issues = 0;
  let revocations = 0;
  await page.route('**/api/auth/join-code/issue', route => {
    if (++issues === 1) return route.fulfill({ status: 503, json: {} });
    return route.fulfill({ json: { code: revocations ? '090871' : '888888', expires_at: '2099-01-01' } });
  });
  await page.route('**/api/auth/join-code/888888/revoke', route => {
    revocations++;
    return route.fulfill({ json: { success: true } });
  });
  await page.goto('/admin/tasting-events/structured-fixture');
  await page.getByRole('alert').getByRole('button', { name: 'Try again' }).click();
  const copy = page.getByRole('button', { name: 'Copy code', exact: true });
  await expect(copy).toHaveText('888888');
  await expect(page.getByText(new URL(baseURL!).host + '/join', { exact: true })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Join this tasting by QR code' })).toBeVisible();
  await copy.click();
  await expect(page.getByRole('alert')).toContainText('Couldn’t copy');
  await expect(page.getByText('Copied', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Revoke + new' }).click();
  await expect(copy).toHaveText('090871');
  expect([revocations, issues]).toEqual([1, 3]);
  await page.getByRole('tab', { name: 'Live' }).click();
  await expect(page).toHaveURL(/structured-fixture\/live$/);
});

test('an unavailable live list keeps the host controls open and can be retried', async ({ page, baseURL }) => {
  await install(page, new URL(baseURL!).origin);
  let unavailable = true;
  await page.route('**/api/sessions/structured-fixture/host-live', route => unavailable
    ? route.fulfill({ status: 503, json: { retryable: false } })
    : route.fallback());
  await page.goto('/admin/tasting-events/structured-fixture');
  const retry = page.getByRole('alert').getByRole('button', { name: 'Try again' });
  await expect(retry).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy code', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Complete tasting' })).toBeVisible();
  unavailable = false;
  await retry.click();
  await expect(page.getByText('Waiting for first guest…')).toBeVisible();
  await expect(retry).toHaveCount(0);
});

test('a live update that the tasting ended on another device retires the invitation and Complete action', async ({ page, baseURL }) => {
  await install(page, new URL(baseURL!).origin);
  let respond!: () => void;
  const held = new Promise<void>(resolve => { respond = resolve; });
  await page.route('**/api/sessions/structured-fixture/host-live', async route => {
    await held;
    return route.fulfill({ json: {
      session: { id: 'structured-fixture', status: 'completed' }, members: [], teas: [], verdicts: [], progress: [],
    } });
  });
  await page.goto('/admin/tasting-events/structured-fixture');
  const invitation = page.getByRole('button', { name: 'Copy code', exact: true });
  try {
    await expect(invitation).toBeVisible();
  } finally {
    respond();
  }
  await expect(page.getByText('Completed', { exact: true })).toBeVisible();
  await expect(invitation).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Complete tasting' })).toHaveCount(0);
  await expect(page.getByText('No guests joined.')).toBeVisible();
});

test('eight guests fit on a short phone and a completed tasting offers no invitation', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await install(page, new URL(baseURL!).origin);
  const session = { id: 'structured-fixture', status: 'completed', title: 'Long Summer Tasting' };
  const members = Array.from({ length: 8 }, (_, i) => ({ user_id: String(i), user_name: 'Guest ' + i }));
  members[0].user_name = 'OneLongGuestNameWithoutSpaces';
  await page.route('**/api/sessions/structured-fixture', route => route.fulfill({ json: { session } }));
  await page.route('**/api/sessions/structured-fixture/host-live', route => route.fulfill({ json: {
    session, members, teas: [{ id: 'tea', tea_name: 'Fixture Oolong', position: 0 }],
    verdicts: [{ user_id: '7', session_tea_id: 'tea', verdict: 'like', tasting_data: { quality: 8 } }],
  } }));
  await page.goto('/admin/tasting-events/structured-fixture/live');
  const table = page.getByRole('table');
  await expect(table.getByText('8', { exact: true })).toBeVisible();
  expect(await table.evaluate(el => el.parentElement!.scrollWidth - el.parentElement!.clientWidth)).toBeLessThanOrEqual(1);
  expect(await table.evaluate(el => el.getBoundingClientRect().right)).toBeLessThanOrEqual(320);
  await page.getByRole('tab', { name: 'Share' }).click();
  await expect(page.getByText('Joined (8)')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy code', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Complete tasting' })).toHaveCount(0);
});

test('tea selection works with a short landscape viewport and keeps the form unsent', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 667, height: 320 });
  const payload = await install(page, new URL(baseURL!).origin);
  await page.goto('/admin/tasting-events/new');
  await chooseTea(page);
  await expect(page.getByRole('button', { name: 'Create group tasting' })).toBeEnabled();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click({ trial: true });
  expect(payload()).toBeUndefined();
});

test('a standalone structured tasting omits the RSVP origin', async ({ page, baseURL }) => {
  const payload = await install(page, new URL(baseURL!).origin);
  await page.goto('/admin/tasting-events/new', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('combobox', { name: 'RSVP event (optional)' })).toHaveValue('', { timeout: 30000 });
  await chooseTea(page);
  await page.getByRole('button', { name: 'Create group tasting' }).click();
  await expect(page).toHaveURL(/\/admin\/tasting-events\/structured-fixture$/);
  expect(payload()).toEqual({ product_ids: ['fixture-tea'] });
  await expect(page.getByText('RSVP event · Saturday Tea Table')).toHaveCount(0);
});

test('an event-derived tasting carries the chosen RSVP and shows its title', async ({ page, baseURL }, info) => {
  const payload = await install(page, new URL(baseURL!).origin);
  await page.goto('/admin/tasting-events/new?eventId=rsvp-event', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('combobox', { name: 'RSVP event (optional)' })).toHaveValue('rsvp-event', { timeout: 30000 });
  await expect(page.getByRole('option', { name: 'Saturday Tea Table' })).toHaveCount(1);
  await chooseTea(page);
  await page.screenshot({ path: info.outputPath('linked-tasting-form.png'), animations: 'disabled', scale: 'css' });
  await page.getByRole('button', { name: 'Create group tasting' }).click();
  await expect(page.getByText('RSVP event · Saturday Tea Table')).toBeVisible();
  expect(payload()).toEqual({ product_ids: ['fixture-tea'], event_id: 'rsvp-event' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath('linked-tasting-room.png'), animations: 'disabled', scale: 'css' });
});

test('retrying a failed stock list keeps the requested RSVP and typed title', async ({ page, baseURL }) => {
  const payload = await install(page, new URL(baseURL!).origin);
  let interrupted = true;
  await page.route('**/api/products', route => interrupted
    ? route.fulfill({ status: 503, json: { error: 'Synthetic stock interruption' } })
    : route.fallback());
  await page.goto('/admin/tasting-events/new?eventId=rsvp-event');
  const title = page.getByRole('textbox', { name: 'Title (optional)' });
  await title.fill('A small tasting');
  await page.getByRole('button', { name: 'Choose teas' }).click();
  const picker = page.getByRole('dialog', { name: 'Teas to taste' });
  await expect(picker.getByRole('alert')).toContainText('Stock', { timeout: 15000 });
  interrupted = false;
  await picker.getByRole('button', { name: 'Try again' }).click();
  await picker.getByRole('button', { name: 'Add Fixture Oolong' }).click();
  await picker.getByRole('button', { name: 'Done' }).click();
  await expect(title).toHaveValue('A small tasting');
  await expect(page.getByRole('combobox', { name: 'RSVP event (optional)' })).toHaveValue('rsvp-event');
  await expect(page.getByRole('button', { name: 'Create group tasting' })).toBeEnabled();
  expect(payload()).toBeUndefined();
});

test('an unavailable requested RSVP is never silently replaced with standalone', async ({ page, baseURL }) => {
  const payload = await install(page, new URL(baseURL!).origin);
  await page.goto('/admin/tasting-events/new?eventId=other-account-event', { waitUntil: 'domcontentloaded' });
  await chooseTea(page);
  await expect(page.getByRole('option', { name: 'RSVP event unavailable' })).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Create group tasting' })).toBeDisabled();
  expect(payload()).toBeUndefined();
  await page.getByRole('combobox', { name: 'RSVP event (optional)' }).selectOption('');
  await expect(page.getByRole('button', { name: 'Create group tasting' })).toBeEnabled();
});
