import { expect, test } from '../fixtures';
import { sentInvoicePath } from '../../src/lib/sentPaths';
import { BALI, call, REVIEW_API, REVIEW_SITE, signIn } from './helpers';

test.use({ launchOptions: { args: ['--mute-audio'] }, serviceWorkers: 'block' });

test('a former shop seller’s invoice preview stays separate from a recipient’s opens', async ({ browser, page }, info) => {
  expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
  expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
  const width = info.project.use.viewport?.width;
  test.skip(width !== 320 && width !== 390, 'The review fixture has invoices for 320 and 390 px.');
  const invoiceId = `rv-sent-preview-${width}`;
  const payUrl = `/people/rv-invoice-seller/pay?account=bali&t=${String(width).repeat(10)}aa`;
  const recordPath = `/api/admin/sends/invoice/${invoiceId}`;
  const setup = async (tab: typeof page) => {
    await tab.context().route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
      ? route.continue() : route.abort());
  };
  const visit = async (who: string) => {
    const context = await browser.newContext({ baseURL: REVIEW_SITE, viewport: info.project.use.viewport, isMobile: true,
      hasTouch: true, serviceWorkers: 'block' });
    try {
      const tab = await context.newPage();
      await setup(tab);
      const session = await signIn(tab, who);
      expect((await call(tab, session, recordPath, { account: BALI })).status).toBe(403);
      await tab.goto(payUrl);
      await expect(tab.getByTestId('pay-sheet-invoice')).toContainText(`RV-SENT-${width}`, { timeout: 20_000 });
      const signal = tab.waitForResponse(response => new URL(response.url()).pathname === '/api/public/link-tea-opened');
      await tab.getByRole('button', { name: 'View Mountain red, test', exact: true }).click();
      expect((await signal).ok()).toBe(true);
      await expect(tab).toHaveURL(/&tea=ft-tea-red$/);
    } finally {
      await context.close();
    }
  };

  await setup(page);
  const owner = await signIn(page, 'owner', { account: BALI });
  const before = await call(page, owner, recordPath);
  expect(before.status).toBe(200);
  expect(before.body.opens.counted_before.times).toBe(3);
  await visit('guestbuyer');
  const preview = await call(page, owner, recordPath);
  expect.soft(preview.body.opens).toMatchObject({ times: 0, by_you: 1, signed_in: [], counted_before: { times: 3 } });
  expect.soft(preview.body.teas[0].times_opened).toBe(0);

  await visit('sol');
  await page.goto(sentInvoicePath(invoiceId));
  const after = await call(page, owner, recordPath);
  expect.soft(after.body.opens).toMatchObject({ times: 1, by_you: 1, signed_in: ['Sol Walker'], counted_before: { times: 3 } });
  expect.soft(after.body.teas[0].times_opened).toBe(1);
  const activity = page.getByRole('region', { name: 'What happened to it' });
  await expect.soft(activity.getByText(/Opened once by Sol Walker/i)).toBeVisible();
  await expect.soft(activity.getByText('You previewed it once.')).toBeVisible();
  await page.screenshot({ path: info.outputPath('sent-invoice-preview.png'), fullPage: true });
});
