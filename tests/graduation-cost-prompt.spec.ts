import { test, expect, type Page } from './fixtures';

/**
 * The cost prompt a sample passes through on its way to the shelf.
 *
 * A sample record holds a name, a weight and a source, and nothing about what
 * was paid. Graduating one used to send `cost_amount: 0, cost_currency: 'NT'`,
 * so the tea landed free and priced at zero times three. Sending nothing is
 * honest and the server refuses it by name, which on its own would make every
 * graduation fail, so the screen asks once, here, and only when the capture
 * card does not already hold the answer.
 *
 * Not part of `npm run test:mobile`: it needs a local API and a signed-in
 * admin. Run it against a sandbox you started yourself:
 *
 *   PLAYWRIGHT_BASE_URL=http://127.0.0.1:7777 npx playwright test tests/graduation-cost-prompt.spec.ts --project=Desktop
 */

const api = process.env.TEAJIA_SANDBOX_API ?? 'http://127.0.0.1:8787';

async function signIn(page: Page) {
  const origins = [new URL(sandbox!), new URL(api)];
  for (const url of origins) expect(['localhost', '127.0.0.1']).toContain(url.hostname);
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (!origins.some(local => local.origin === url.origin)) return route.abort();
    // Keep all shop reads and writes on the same local Worker that issued the session.
    if (url.pathname.startsWith('/api/')) return route.continue({ url: api + url.pathname + url.search });
    return route.continue();
  });
  const response = await page.request.post(api + '/api/auth/login', {
    data: { identifier: 'sandbox', password: 'sandbox' }, maxRedirects: 0,
  });
  expect(response.status()).toBe(200);
  const { token, active_account_id } = await response.json();
  await page.addInitScript(({ jwt, account }) => {
    localStorage.setItem('teajia_token', jwt);
    localStorage.setItem('teajia_active_account', account);
  }, { jwt: token, account: active_account_id });
}

/* Skipped unless you point it at a sandbox you started. The managed dev server
   the rest of the suite uses answers every API call from a mock, and this walk
   needs a signed-in admin and a real local worker, so running it there would
   fail for the environment rather than for the behaviour. A test that goes red
   for the wrong reason gets ignored, and then so do the others. */
const sandbox = process.env.PLAYWRIGHT_BASE_URL;
test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });
test.skip(!sandbox, 'needs a local sandbox: set PLAYWRIGHT_BASE_URL');

test('a sample cannot reach the shelf without saying what it cost', async ({ page }, info) => {
  await signIn(page);
  page.on('dialog', dialog => dialog.accept());

  await page.goto('/admin/compass?sampleOrder=manage');

  await page.getByRole('button', { name: 'New batch' }).click();
  await page.getByPlaceholder('e.g. July Wuyi samples').fill('Wuyi envelope samples');
  await page.getByRole('button', { name: 'Create batch' }).click();

  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByPlaceholder('e.g. Tie Guan Yin, Da Hong Pao…').fill('Shui Xian');
  await page.getByRole('button', { name: 'Add sample' }).click();
  // The sheet stays open for the next sample; close it to reach the list.
  await page.getByRole('button', { name: 'Close' }).last().click();
  await expect(page.getByRole('button', { name: 'Add sample' })).toHaveCount(0);

  // The graduate control only appears once a sample is worth ordering, so walk
  // the status button round to Favorite.
  const statusButton = page.getByTitle('Click to change status').first();
  for (let i = 0; i < 8; i++) {
    if ((await statusButton.innerText()).trim().toLowerCase().startsWith('favorite')) break;
    await statusButton.click();
  }

  await page.getByTitle('Graduate to inventory').first().click();

  // The prompt: a question, a currency, a price, and what a zero means.
  const prompt = page.getByRole('dialog', { name: 'What did this cost?', exact: true });
  await expect(prompt).toBeVisible();
  await expect(page.getByText('Enter 0 if it was a gift.')).toBeVisible();
  await expect(prompt.getByLabel('Price paid')).toBeVisible();

  // Yuan by default, because nobody chose a currency on this entry.
  await expect(prompt.getByLabel('Currency')).toHaveValue('Yuan');

  /* Let the sheet finish arriving before the picture is taken, and prove it is
     ON TOP rather than merely present: an element behind another one passes
     every check a test usually makes and is still unreadable. */
  await page.waitForTimeout(600);
  const box = await prompt.boundingBox();
  expect(box, 'the prompt has no box on screen').not.toBeNull();
  const onTop = await prompt.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return el.contains(hit) || (hit ? hit.contains(el) : false);
  });
  expect(onTop, 'something is drawn over the prompt').toBe(true);

  await page.screenshot({ path: info.outputPath('asks.png'), fullPage: false });

  // Empty is not an answer, and saying so is the point.
  await prompt.getByRole('button', { name: 'Add to inventory' }).click();
  await expect(page.getByText('Leaving it empty is not an answer.')).toBeVisible();
  await page.screenshot({ path: info.outputPath('empty-refused.png'), fullPage: false });

  // A gift is a real tea.
  await prompt.getByLabel('Price paid').fill('0');
  await expect(prompt.getByLabel('Price paid')).toHaveValue('0');
  await page.screenshot({ path: info.outputPath('zero-is-an-answer.png'), fullPage: false });
});
