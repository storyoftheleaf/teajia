import { expect, stubBrowserServices, test } from './fixtures';

test.skip(process.env.TEAJIA_PERSONAL_PILOT_BROWSER !== '1', 'Requires the isolated personal seller Worker');
test.use({ launchOptions: { args: ['--mute-audio'] }, serviceWorkers: 'block' });

for (const outcome of ['committed', 'raced', 'refused', 'different buyer'] as const) {
  test('editing a note after an interrupted checkout when the first request ' + outcome, async ({ page, context, request, baseURL, hasTouch }) => {
    test.setTimeout(60_000);
    if (!baseURL || !/^http:\/\/127\.0\.0\.1:\d+$/.test(baseURL)) {
      throw new Error('Use an isolated loopback Vite site for the personal seller pilot.');
    }
    await context.route('**/*', route => new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort());
    await stubBrowserServices(context);
    const fixtures = await request.get('/api/pilot-test-fixtures');
    expect(fixtures.ok()).toBe(true);
    const { offer, seller } = await fixtures.json();
    const auth = { Authorization: 'Bearer ' + seller.token, 'X-Teajia-Account': seller.accountId };
    const offerPath = '/api/products/' + seller.holdingId + '/personal-offer';
    const published = await request.post(offerPath, { headers: auth, data: offer });
    expect(published.ok(), await published.text()).toBe(true);
    const { product_id: productId } = await published.json();
    const customer = 'Fixture retry buyer ' + crypto.randomUUID().slice(0, 8);
    const email = customer.toLowerCase().replaceAll(' ', '-') + '@example.test';

    await page.goto(`/shop/product/${productId}?store=${seller.slug}`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Add to order', exact: true }).first().click();
    await page.getByRole('button', { name: /Added .*50 g\. Open order/ }).click();
    await expect(page.getByRole('heading', { name: 'Your order' })).toBeVisible();
    await page.getByLabel('Town or city').fill('Tokyo');
    await page.getByLabel('Country', { exact: true }).fill('Japan');
    await page.getByLabel('Your name').fill(customer);
    const emailChoice = page.getByRole('radio', { name: /Website|Email/ });
    if (await emailChoice.count()) await emailChoice.check();
    await page.getByLabel('Your email address').fill(email);

    let originalOrder: { invoice_id: string; tracking_token: string; ref_number: string } | undefined;
    const sent: Record<string, unknown>[] = [];
    await page.route('**/api/inquiries', async route => {
      if (route.request().method() !== 'POST') return route.continue();
      sent.push(route.request().postDataJSON());
      if (sent.length > 1) {
        if (outcome === 'raced') {
          const winner = await request.post('/api/inquiries', { data: sent[0] });
          expect(winner.status(), await winner.text()).toBe(201);
          originalOrder = await winner.json();
        }
        return route.continue();
      }
      if (outcome === 'refused') {
        return route.fulfill({ status: 422, json: { error: 'Fixture order rejected before saving' } });
      }
      if (outcome === 'committed' || outcome === 'different buyer') {
        const response = await route.fetch();
        expect(response.status(), await response.text()).toBe(201);
        originalOrder = await response.json();
      }
      return route.fulfill({ status: 502, json: { error: 'Fixture order reply lost' } });
    });
    const submit = page.getByRole('button', { name: 'Place order request', exact: true });
    const [dropped] = await Promise.all([
      page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/inquiries'),
      submit.click(),
    ]);
    expect(dropped.status()).toBe(outcome === 'refused' ? 422 : 502);
    await expect(page.getByRole('alert')).toContainText(outcome === 'refused' ? 'Fixture order rejected' : 'Fixture order reply lost');
    const addNote = page.getByText('Add a note (optional)', { exact: true });
    if (hasTouch) await addNote.tap();
    else await addNote.click();
    await page.getByRole('textbox', { name: 'Order note' }).fill('Fixture edit after unconfirmed request');

    let nextOrder = originalOrder;
    if (outcome === 'different buyer') {
      await page.getByLabel('Your name').fill(customer + ' new guest');
      await page.getByLabel('Your email address').fill('new-' + email);
    }
    if (outcome === 'refused' || outcome === 'different buyer') {
      const [accepted] = await Promise.all([
        page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/inquiries'),
        submit.click(),
      ]);
      expect(accepted.status()).toBe(201);
      nextOrder = await accepted.json();
      await page.getByRole('link', { name: /^View order status/ }).click();
    } else {
      await submit.click();
    }
    if (outcome === 'raced') {
      await expect.poll(() => originalOrder?.invoice_id).toBeTruthy();
      nextOrder = originalOrder;
    }
    expect(nextOrder?.invoice_id).toBeTruthy();
    await expect.soft(page).toHaveURL(new RegExp('/order/' + nextOrder!.tracking_token + '$'));
    expect.soft(sent).toHaveLength(2);
    if (outcome === 'different buyer') {
      expect(nextOrder!.tracking_token).not.toBe(originalOrder!.tracking_token);
      expect(nextOrder!.invoice_id).not.toBe(originalOrder!.invoice_id);
    } else {
      expect(new Set(sent.map(attempt => attempt.tracking_token))).toEqual(new Set([nextOrder!.tracking_token]));
    }
    const invoices = await request.get('/api/invoices', { headers: auth });
    expect(invoices.ok()).toBe(true);
    const rows = await invoices.json() as { id: string; status: string; customer_name: string }[];
    const matching = rows.filter(invoice => invoice.customer_name === customer);
    expect(matching.map(({ id, status }) => ({ id, status })))
      .toEqual([{ id: (originalOrder ?? nextOrder)!.invoice_id, status: 'Draft' }]);
    if (outcome === 'different buyer') {
      expect(rows.filter(invoice => invoice.customer_name === customer + ' new guest'))
        .toMatchObject([{ id: nextOrder!.invoice_id, status: 'Draft' }]);
    }
  });
}
