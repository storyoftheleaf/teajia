import { readFile } from 'node:fs/promises';
import { expect, stubBrowserServices, test, type Page } from '../fixtures';
import { REVIEW_API, REVIEW_SITE, call, login, signIn } from './helpers';

test.use({ launchOptions: { args: ['--mute-audio'] } });

async function visibility(page: Page, state: 'hidden' | 'visible') {
  await page.evaluate(value => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value });
    document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
  }, state);
}

test('the former host can reach and download only their own record after foregrounding Journey', async ({ page, context }, testInfo) => {
  test.skip(!testInfo.project.name.startsWith('phone-'), 'exercise the export on a phone');
  expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
  expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
  await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
    ? route.continue() : route.abort());
  await stubBrowserServices(context);
  const owner = await login(page, 'owner');
  const guest = await login(page, 'guest');
  const hosting = await context.newPage();
  const host = await signIn(page, 'host');
  const setStopped = (stopped: boolean) => call(page, owner, '/api/platform/users/fh-user-ana/hosting-stopped', {
    method: 'PUT', data: { stopped },
  });
  const restarted = await setStopped(false);
  expect(restarted.status, JSON.stringify(restarted.body)).toBe(200);
  await page.goto('/account/sits', { waitUntil: 'domcontentloaded' });
  const archive = page.getByRole('region', { name: 'Tables', exact: true });
  const start = archive.getByRole('link', { name: 'Host a table' });
  await expect(start).toBeVisible({ timeout: 25_000 });

  await hosting.goto('/account/host', { waitUntil: 'domcontentloaded' });
  await expect(hosting.getByRole('button', { name: /Make the table/ })).toBeVisible({ timeout: 25_000 });
  try {
    await Promise.all([visibility(page, 'hidden'), visibility(hosting, 'hidden')]);
    const stopped = await setStopped(true);
    expect(stopped.status, JSON.stringify(stopped.body)).toBe(200);
    const standing = await call(page, host, '/api/me/hosting');
    expect(standing.body).toMatchObject({ doors: null, stopped: true, record_only: true });
    await Promise.all([visibility(page, 'visible'), visibility(hosting, 'visible')]);
    await expect(hosting.getByText(/New tables are paused/)).toBeVisible();
    const copy = hosting.getByTestId('host-record').getByRole('button', { name: 'Keep a copy of your record', exact: true });
    await expect(copy).toBeVisible();
    await expect(hosting.getByRole('button', { name: /Make the table/ })).toHaveCount(0);
    const download = archive.getByRole('button', { name: 'Download my record', exact: true });
    await expect(download).toBeVisible();
    await expect(start).toHaveCount(0);
    for (const [tab, trigger] of [[hosting, copy], [page, download]] as const) {
      const [saved] = await Promise.all([tab.waitForEvent('download'), trigger.tap()]);
      expect(saved.suggestedFilename()).toMatch(/^teajia-record-\d{4}-\d{2}-\d{2}\.json$/);
      const raw = await readFile(await saved.path(), 'utf8');
      const record = JSON.parse(raw);
      expect(record).toMatchObject({ kind: 'teajia-host-record', version: 1, host: { name: 'Ana Host' } });
      expect(record.tables.map((table: { title: string }) => table.title)).toContain('Ana’s table, a test sit');
      expect(raw).not.toMatch(/fh-magic|phone_number|@sandbox\.test|seat_token|First table, a test sit/);
    }
    // Mei may have made a table during the owner walk. The query must return only her own record.
    const baseline = await call(page, guest, '/api/me/record');
    expect(baseline.status).toBe(200);
    const guestOwnRecord = await call(page, guest, '/api/me/record?host=fh-user-ana');
    expect(guestOwnRecord.status).toBe(200);
    expect(guestOwnRecord.body.tables).toEqual(baseline.body.tables);
    expect(guestOwnRecord.body.tables).not.toContainEqual(expect.objectContaining({ title: 'Ana’s table, a test sit' }));
    expect(guestOwnRecord.body.host.name).not.toBe('Ana Host');
    expect((await call(page, null, '/api/me/record')).status).toBe(401);
  } finally {
    await setStopped(false);
  }
});

test('a host can recover their existing tables in Journey and below the host card', async ({ page, context }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone-320', 'exercise the narrowest host archive');
  expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
  expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
  await context.route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
    ? route.continue() : route.abort());
  await signIn(page, 'host');
  let offline = true;
  await page.route('**/api/me/tables', route => offline
    ? route.fulfill({ status: 503, json: { error: 'Synthetic hosted read interruption' } })
    : route.continue());
  for (const [path, archive] of [
    ['/account/sits', page.getByRole('region', { name: 'Tables', exact: true })],
    ['/account/host', page.getByTestId('host-foot')],
  ] as const) {
    offline = true;
    await page.goto(path);
    const problem = archive.getByRole('alert').filter({ hasText: 'We could not open your hosted tables just now.' });
    await expect(problem).toBeVisible({ timeout: 25_000 });
    offline = false;
    await problem.getByRole('button', { name: 'Try again' }).click();
    await expect(archive.getByRole('link', { name: /Ana’s table, a test sit/ })).toBeVisible();
    await expect(problem).toHaveCount(0);
  }
});
