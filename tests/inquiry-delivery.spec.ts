import { expect, test } from './fixtures';

test('failed inquiry remains editable and offers a populated email fallback', async ({ page }) => {
  let attempts = 0;
  await page.route('**/api/inquiries', route => {
    attempts += 1;
    return attempts === 1
      ? route.fulfill({ status: 503, json: { error: 'offline' } })
      : route.fulfill({ status: 201, json: { ok: true } });
  });
  await page.goto('/advise');
  await page.getByRole('button', { name: 'Start a conversation' }).first().click();
  await page.getByLabel('Your name').fill('Lin Chen');
  await page.getByLabel('your@email.com').fill('lin@example.com');
  await page.getByLabel('Anything else you want Teajia to know? (optional)').fill('I would like a tea program for a small studio.');
  await page.getByLabel('your@email.com').press('Enter');

  await expect(page.getByRole('alert')).toContainText('not delivered');
  await expect(page.getByText("Thank you. I'll be in touch soon.")).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible();
  const href = await page.getByRole('link', { name: 'email hello@teajia.com' }).getAttribute('href');
  expect(href).toContain('mailto:hello@teajia.com');
  expect(decodeURIComponent(href || '')).toContain('Lin Chen');
  expect(decodeURIComponent(href || '')).toContain('I would like a tea program for a small studio.');
  const draft = await page.evaluate(() => localStorage.getItem('teajia_inquiry_draft'));
  expect(JSON.parse(draft || '{}').email).toBe('lin@example.com');

  await page.getByLabel('your@email.com').press('Enter');
  await expect(page.getByText("Thank you. I'll be in touch soon.")).toBeVisible();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('teajia_inquiry_draft'))).toBeNull();
});

test('storage failure never claims that the inquiry draft was saved', async ({ page }) => {
  await page.addInitScript(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key: string, value: string) {
      if (key === 'teajia_inquiry_draft') throw new DOMException('blocked', 'QuotaExceededError');
      return original.call(this, key, value);
    };
  });
  await page.route('**/api/inquiries', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
  await page.goto('/advise');
  await page.getByRole('button', { name: 'Start a conversation' }).first().click();
  await page.getByLabel('Your name').fill('Mei');
  await page.getByLabel('your@email.com').fill('mei@example.com');
  await page.getByLabel('Anything else you want Teajia to know? (optional)').fill('A small private tea gathering.');
  await page.getByLabel('your@email.com').press('Enter');

  await expect(page.getByRole('alert')).toContainText('could not save your draft');
  await expect(page.getByRole('alert')).not.toContainText('draft is saved');
  await expect(page.getByRole('link', { name: 'email hello@teajia.com' })).toHaveAttribute('href', /mailto:hello@teajia\.com/);
});

test('corrupt saved fields fall back safely without breaking interests or email fallback', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('teajia_inquiry_draft', JSON.stringify({ interests: null, name: 42 }));
  });
  await page.route('**/api/inquiries', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
  await page.goto('/advise');
  await page.getByRole('button', { name: 'Start a conversation' }).first().click();

  await expect(page.getByLabel('Your name')).toHaveValue('');
  await page.getByRole('button', { name: 'Tell us more (optional)' }).click();
  await page.getByText('Tea sourcing', { exact: true }).click();
  await expect(page.getByLabel('Tea sourcing')).toBeChecked();
  await page.getByLabel('Your name').fill('Ari');
  await page.getByLabel('your@email.com').fill('ari@example.com');
  await page.getByLabel('Anything else you want Teajia to know? (optional)').fill('A guided tasting.');
  await page.getByLabel('your@email.com').press('Enter');

  const fallback = page.getByRole('link', { name: 'email hello@teajia.com' });
  await expect(fallback).toBeVisible();
  expect(decodeURIComponent(await fallback.getAttribute('href') || '')).toContain('Tea sourcing');
});

// Both of these opened WhatsApp with no number in the link until 2026-12-29, so
// the message was addressed to nobody and Teajia never heard about it.
test.describe('the business doors write to Teajia', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      window.open = (url) => { document.documentElement.dataset.opened = String(url); return null; };
    });
  });
  const shopWithNumber = (whatsapp_number: string | null) => ({ json: { id: 'shop', slug: 'teajia-bali', name: 'Teajia', whatsapp_number } });
  const askForATasting = async (page: import('@playwright/test').Page) => {
    await page.goto('/for-your-space');
    await page.getByLabel('Your name').fill('Made-up Person');
    await page.getByLabel('Name of the place').fill('Made-up Hotel');
    await page.getByLabel('Kind of place').selectOption('Hotel or resort');
    await page.getByLabel('your@email.com').fill('person@example.com');
  };

  test('Ask for a tasting opens Teajia’s own WhatsApp and keeps a copy in Manage', async ({ page }) => {
    let saved: Record<string, unknown> | null = null;
    await page.route('**/api/s/teajia-bali', route => route.fulfill(shopWithNumber('+62 800 0000 000')));
    await page.route('**/api/inquiries', route => { saved = route.request().postDataJSON(); return route.fulfill({ status: 201, json: { ok: true } }); });
    await askForATasting(page);
    await page.getByRole('button', { name: /Send via WhatsApp/ }).click();
    await expect(page.locator('html')).toHaveAttribute('data-opened', /^https:\/\/wa\.me\/628000000000\?text=.*Made-up%20Hotel/);
    await expect(page.getByText(/Teajia has a copy, with person@example\.com/)).toBeVisible();
    expect(saved).toMatchObject({ source: 'consult', name: 'Made-up Person', email: 'person@example.com', interests: ['Tea for a business'] });
  });

  test('with no WhatsApp number and no answer from the shop, the email carries the words', async ({ page }) => {
    await page.route('**/api/s/teajia-bali', route => route.fulfill(shopWithNumber(null)));
    await page.route('**/api/inquiries', route => route.fulfill({ status: 503, json: { error: 'offline' } }));
    await askForATasting(page);
    await page.getByRole('button', { name: /^Send/ }).click();
    await expect(page.getByText('Your note did not arrive')).toBeVisible();
    await expect(page.locator('html')).not.toHaveAttribute('data-opened', /./);
    const href = await page.getByRole('link', { name: 'hello@teajia.com' }).first().getAttribute('href');
    expect(decodeURIComponent(href ?? '')).toContain('Made-up Hotel');
  });

  test('Ask about opening a shop is addressed to Teajia, or leads to Contact', async ({ page }) => {
    await page.route('**/api/s/teajia-bali', route => route.fulfill(shopWithNumber('+62 800 0000 000')));
    await page.goto('/store-launch-playbook');
    await expect(page.getByRole('link', { name: 'Ask about opening a shop' })).toHaveAttribute('href', /^https:\/\/wa\.me\/628000000000\?text=/);
    await page.route('**/api/s/teajia-bali', route => route.fulfill(shopWithNumber(null)));
    await page.goto('/store-launch-playbook');
    await expect(page.getByRole('link', { name: 'Ask about opening a shop' })).toHaveAttribute('href', '/contact?about=opening%20a%20tea%20shop');
  });
});
