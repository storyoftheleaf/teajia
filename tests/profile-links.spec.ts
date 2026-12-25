import { expect, test, type Page } from './fixtures';
import { gateBody, kenjiMethods, KENJI_SHARE_TOKEN, mockCreatorApi, signInAs } from './helpers/creatorFixtures';

const share = '/people/kenji-tanaka/pay?amount=12&currency=USD&reference=TEST-005&t=' + KENJI_SHARE_TOKEN;
const access = '**/api/public/people/kenji-tanaka/pay-access';

async function invoice(page: Page, seller: boolean, packs = 1) {
  await mockCreatorApi(page, { viewer: seller ? 'owner' : 'approved' });
  await signInAs(page);
  let kept = false;
  await page.route(access + '?**', route => route.fulfill({ json: {
    access: 'open', via: 'link', contributor: gateBody.contributor, payment: kenjiMethods,
    viewer: { signed_in: true, is_owner: seller },
    invoice: {
      invoice_number: 'TEST-005', outstanding_usd: 12, kept, yours_to_send: seller,
      lines: Array.from({ length: packs }, () => ({
        product_id: 'spring', name: 'Spring red', quantity: 30 / packs, unit: 'g', type: 'Red', line_total_usd: 12 / packs,
      })),
    },
  } }));
  return () => { kept = true; };
}

test('a seller can select the same short invoice address when a copy fails and retry it', async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 640 });
  await invoice(page, true);
  await page.addInitScript(() => {
    let first = true;
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (value: string) => {
      if (first) { first = false; throw new Error('Clipboard refused'); }
      document.body.dataset.copied = value;
    } } });
  });
  // A stale link must still copy the invoice number the seller actually sees.
  await page.goto(share.replace('reference=TEST-005', 'reference=OLD-123'));
  const prompt = page.getByTestId('pay-yours-to-send');
  const expectInlineIcon = async () => {
    const layout = await prompt.getByRole('button', { name: /^(Copy the link|Link copied)$/ }).evaluate(button => {
      const icon = button.querySelector('svg')!.getBoundingClientRect();
      const text = document.createRange();
      text.selectNodeContents(button.lastElementChild!.lastChild!);
      const label = text.getBoundingClientRect();
      return { gap: label.left - icon.right, offset: Math.abs(icon.top + icon.height / 2 - label.top - label.height / 2) };
    });
    expect(layout.gap).toBeGreaterThan(0);
    expect(layout.offset).toBeLessThan(3);
  };
  const copy = prompt.getByRole('button', { name: 'Copy the link' });
  await copy.click();
  const field = prompt.getByRole('textbox', { name: 'Private link to copy' });
  const short = new URL('/i/TEST-005-' + KENJI_SHARE_TOKEN.slice(0, 12), page.url()).href;
  await expect(field).toHaveValue(short);
  await expect(field).toHaveJSProperty('readOnly', true);
  await expectInlineIcon();
  await field.focus();
  expect(await field.evaluate((el: HTMLInputElement) => el.value.slice(el.selectionStart!, el.selectionEnd!))).toBe(short);
  await copy.click();
  await expect(prompt.getByText('Link copied')).toBeVisible();
  await expectInlineIcon();
  await expect(page.locator('body')).toHaveAttribute('data-copied', short);
  await expect(field).toHaveCount(0);
});

test('public favorites can be shared without a clipboard', async ({ page }) => {
  await mockCreatorApi(page);
  await page.route('**/api/public/people/kenji-tanaka/favorites', route => route.fulfill({ json: { favorites: [] } }));
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  // A short public list should keep both the heading and the share action in view.
  await page.route('**/api/people', route => route.fulfill({ json: { contributors: [] } }));
  await page.setViewportSize({ width: 568, height: 320 });
  const cleanUrl = '/people/kenji-tanaka/favorites';
  await page.goto(cleanUrl + '?t=private#saved');
  const copy = page.getByRole('button', { name: 'Copy public favorites link' });
  await expect(copy).toBeVisible();
  await page.evaluate(async () => {
    await document.fonts.ready;
    // The page's own end; the site footer follows it.
    document.getElementById('main-content')!.scrollIntoView({ block: 'end', behavior: 'instant' });
  });
  await expect(page.getByRole('heading', { name: 'Favorite teas', exact: true })).toBeInViewport({ ratio: 1 });
  await expect(copy).toBeInViewport({ ratio: 1 });
  await copy.click();
  await expect(page.getByRole('textbox', { name: 'Link to copy', exact: true })).toHaveValue(new URL(cleanUrl, page.url()).href);
});

test('an interrupted save offers a retry for the same invoice without repeating the order', async ({ page }) => {
  const complete = await invoice(page, false);
  const tokens: string[] = [];
  const writes: string[] = [];
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (request.method() === 'POST' && /\/orders\b|\/pay-access\//.test(path)) writes.push(path);
  });
  await page.route(access + '/keep', route => {
    tokens.push(route.request().postDataJSON().token);
    if (tokens.length === 1) return route.fulfill({ status: 503, json: { error: 'Temporary interruption' } });
    complete();
    return route.fulfill({ json: { ok: true, already: true, teas: [{ product_id: 'spring' }], not_kept: [] } });
  });
  await page.goto(share.replace('amount=12', 'amount=18') + '&keep=1&keepTea=spring');
  await expect(page.getByTestId('pay-sheet-invoice')).toContainText('TEST-005');
  await expect(page.getByTestId('pay-your-teas')).toHaveCount(0);
  const retry = page.getByRole('button', { name: 'Retry saving invoice' });
  await expect(retry).toBeVisible();
  await expect.poll(() => new URL(page.url()).searchParams.get('amount')).toBe('12.00');
  expect(new URL(page.url()).searchParams.has('keep')).toBe(false);
  expect(new URL(page.url()).searchParams.has('keepTea')).toBe(false);
  await page.getByRole('button', { name: 'Stop keeping Spring red', exact: true }).click();
  await retry.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('pay-your-teas')).toBeVisible();
  await expect(retry).toHaveCount(0);
  await expect(page.getByTestId('pay-invoice-total')).toContainText('$12');
  await expect(page.getByRole('button', { name: 'Keep Spring red', exact: true })).toBeVisible();
  expect(tokens).toEqual([KENJI_SHARE_TOKEN, KENJI_SHARE_TOKEN]);
  expect(writes).toEqual(Array(2).fill('/api/public/people/kenji-tanaka/pay-access/keep'));
});

test('a forwarded invoice leaves the saved tea in place without identifying the first buyer', async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 640 });
  await invoice(page, false);
  await page.route(access + '/keep', route => route.fulfill({
    status: 409, json: { error: 'This invoice is already kept by someone else' },
  }));
  await page.goto(share);
  await page.getByRole('button', { name: 'Keep Spring red', exact: true }).click();
  await expect(page.getByTestId('pay-not-kept')).toHaveText('This invoice wasn’t added to your account.');
  await expect(page.getByRole('button', { name: 'Stop keeping Spring red', exact: true })).toBeVisible();
  await expect(page.getByText('This invoice is already kept by someone else')).toHaveCount(0);
  await expect(page.getByTestId('pay-your-teas')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Retry saving invoice' })).toHaveCount(0);
});

test('the second pack of a tea adds the shop product to a collection', async ({ page }) => {
  await invoice(page, false, 2);
  const saved: string[] = [];
  await page.route(access + '/keep', route => route.fulfill({ status: 409, json: { error: 'Unavailable' } }));
  await page.route('**/api/me/collections', route => route.fulfill({ json: { collections: [{
    id: 'my-list', title: 'My reds', source: 'made', product_ids: saved,
  }] } }));
  await page.route('**/api/me/collections/my-list/items', route => {
    saved.push(route.request().postDataJSON().product_id);
    return route.fulfill({ json: { ok: true, added: true, item_count: 1 } });
  });
  await page.goto(share);
  const packs = page.getByTestId('pay-invoice-teas').locator('[data-tea-ledger-row]');
  await expect(packs).toHaveCount(2);
  await packs.nth(1).getByRole('button', { name: 'Keep Spring red', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Stop keeping Spring red', exact: true })).toHaveCount(2);
  await packs.nth(1).getByRole('button', { name: 'Add to a collection' }).click();
  const list = page.getByTestId('save-picker').getByRole('menuitemcheckbox', { name: /My reds/ });
  await list.click();
  await expect(list).toHaveAttribute('aria-checked', 'true');
  expect(saved).toEqual(['spring']);
});

test('a busy invoice can be retried without repeating a refusal or identifying the buyer', async ({ page }) => {
  await invoice(page, false);
  const attempts: string[] = [];
  await page.route(access + '/keep', route => {
    attempts.push(route.request().postDataJSON().token);
    if (attempts.length === 1) {
      return route.fulfill({ status: 409, json: { error: 'This invoice is being updated. Try again in a moment.' } });
    }
    return route.fulfill({ status: 403, json: { code: 'not_your_invoice', error: 'This invoice is for another email.' } });
  });
  await page.goto(share + '&keep=1&keepTea=spring');
  const retry = page.getByRole('button', { name: 'Retry saving invoice' });
  await expect(retry).toBeVisible();
  // Keep was chosen before signing in. This tea stays saved even if the invoice cannot be claimed.
  const chosen = page.getByRole('button', { name: 'Stop keeping Spring red', exact: true });
  await expect(chosen).toBeVisible();
  expect(attempts).toHaveLength(1);
  await retry.click();
  await expect(page.getByTestId('pay-not-kept')).toHaveText('This invoice wasn’t added to your account.');
  await expect(page.getByText(/another email/)).toHaveCount(0);
  await expect(chosen).toBeVisible();
  await expect(retry).toHaveCount(0);
  await expect(page.getByTestId('pay-your-teas')).toHaveCount(0);
  expect(attempts).toEqual([KENJI_SHARE_TOKEN, KENJI_SHARE_TOKEN]);
});
