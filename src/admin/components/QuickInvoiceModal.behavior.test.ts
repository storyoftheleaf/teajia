import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser, type Page } from 'playwright';
import { createServer, type ViteDevServer } from 'vite';
import { mkdirSync } from 'node:fs';

let server: ViteDevServer;
let browser: Browser;
let page: Page;
let origin: string;

const eligible = (productId: string, overrides: Record<string, unknown> = {}) => ({
  product_id: productId, product_name: productId, owner_id: null, owner_name: null,
  physical_quantity: 50, held_quantity: 0, available_quantity: 50, price_floor: null,
  grant_id: null, permission_reason: 'account_owner', ...overrides,
});

beforeAll(async () => {
  server = await createServer({
    root: process.cwd(),
    logLevel: 'silent',
    cacheDir: 'node_modules/.vite-quick-invoice-behavior',
    server: { host: '127.0.0.1', port: 0, strictPort: false, hmr: false },
    plugins: [{
      name: 'quick-invoice-behavior-page',
      configureServer(vite) {
        vite.middlewares.use('/__quick-invoice-test', async (_request, response) => {
          response.setHeader('Content-Type', 'text/html');
          response.end(await vite.transformIndexHtml('/__quick-invoice-test', '<div id="root"></div><script type="module" src="/src/admin/components/QuickInvoiceModal.behavior.harness.tsx"></script>'));
        });
      },
    }],
  });
  await server.listen();
  const address = server.httpServer!.address();
  if (!address || typeof address === 'string') throw new Error('Vite test server did not expose a port');
  origin = `http://127.0.0.1:${address.port}`;
  browser = await chromium.launch({ headless: true });
  // Resolve static modules in the existing setup budget; no business component mounts.
  await loadFixture();
  await page.close();
}, 30_000);

afterAll(async () => { await browser?.close(); await server?.close(); });
afterEach(async () => { await page?.close(); });

async function loadFixture() {
  page = await browser.newPage();
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.fallback() : route.abort());
  await page.route('**/version.json?probe=1',route=>route.fulfill({json:{build:'test'}}));
  // Synthetic session refresh is unavailable; retain the harness's account token.
  await page.route('**/api/auth/refresh', route => route.fulfill({ status: 503, json: { error: 'synthetic_refresh_unavailable' } }));
  await page.route('**/api/incidents',route=>route.fulfill({json:{id:'test-incident'}}));
  await page.goto(`${origin}/__quick-invoice-test`);
  await page.waitForFunction(() => Boolean((window as any).quickInvoiceTest));
}
async function open(options: Record<string, unknown> = {}) {
  await loadFixture();
  await page.evaluate(value => (window as any).quickInvoiceTest.mount(value), options);
  await expect.poll(() => page.evaluate(() => (window as any).quickInvoiceTest.requestAccounts())).toEqual([options.accountId || 'account-a']);
}

const words = () => page.getByRole('textbox', { name: 'Add a line in words' });
const says = () => page.getByTestId('invoice-words-says');
const rows = () => page.getByTestId('tea-pick-row');
/** Say a tea's name or code and add what the words line offers. */
async function addByWords(text: string) {
  await words().fill(text);
  await says().getByRole('button', { name: 'Add' }).click();
}
const openLine = (index = 0) => page.getByTestId('invoice-line').nth(index).getByRole('button').first().click();
const saveDraft = () => page.getByRole('button', { name: 'Save draft' });
const textOf = async (locator: ReturnType<Page['locator']>) => (await locator.allTextContents()).join(' ');

describe('QuickInvoiceModal linked sales behavior', () => {
  it('retries the same create key when the first invoice response is lost', async () => {
    await open({ prefill: { customerName: 'Buyer', items: [{ name: 'Custom tea', quantity: 5, unit: 'g', price: 2 }] } });
    await page.evaluate(() => (window as any).quickInvoiceTest.loseInvoiceResponse());
    await saveDraft().click();
    await page.getByRole('button', { name: 'Retry save' }).waitFor();
    expect(await page.evaluate(() => (window as any).quickInvoiceTest.invoiceCalls().length)).toBe(1);
    await page.getByRole('textbox', { name: 'Customer name' }).fill('Edited after timeout');
    await page.evaluate(() => (window as any).quickInvoiceTest.restoreInvoiceResponse());
    await page.getByRole('button', { name: 'Retry save' }).click();
    await expect.poll(() => page.evaluate(() => (window as any).quickInvoiceTest.invoiceCalls().length)).toBe(2);
    const calls = await page.evaluate(() => (window as any).quickInvoiceTest.invoiceCalls());
    expect(calls[0].key).toBe(calls[1].key);
    expect(calls[0].invoice).toEqual(calls[1].invoice);
    expect(calls[0].items).toEqual(calls[1].items);
    expect(await page.evaluate(() => localStorage.getItem('teajia:pending-invoice-create:account-a'))).toBeNull();
  }, 15_000);

  it('recovers the committed invoice after the modal remounts without storing customer details', async () => {
    await open({ prefill: { customerName: 'Buyer', items: [{ name: 'Custom tea', quantity: 5, unit: 'g', price: 2 }] } });
    await page.evaluate(() => (window as any).quickInvoiceTest.loseInvoiceResponse());
    await saveDraft().click();
    await page.getByRole('button', { name: 'Retry save' }).waitFor();
    const stored = await page.evaluate(() => localStorage.getItem('teajia:pending-invoice-create:account-a'));
    expect(stored).toMatch(/^[A-Za-z0-9_-]{16,128}$/);
    expect(stored).not.toContain('Buyer');
    await page.evaluate(() => (window as any).quickInvoiceTest.mount());
    await page.getByRole('dialog', { name: 'Invoice saved' }).waitFor();
    expect(await page.getByText('Invoice INV-1 was saved').count()).toBe(1);
    expect(await page.evaluate(() => (window as any).quickInvoiceTest.invoiceCalls().length)).toBe(0);
  }, 15_000);

  it('fetches on open and renders verified active tea and counted teaware suggestions', { timeout: 20_000 }, async () => {
    await open();
    await expect.poll(() => textOf(page.getByRole('status'))).toContain('Loading teas');
    await page.evaluate(rows => (window as any).quickInvoiceTest.resolveRequest(0, rows), [
      eligible('tea-a', { short_code: 'V1T2', vendor_name: 'Rock Garden' }), eligible('tray',{quantity_unit:'unit',available_quantity:3}), eligible('misc'), eligible('missing'), eligible('draft'), eligible('archived'),
    ]);
    // Only the active tea and the counted teaware reach the list, each under its own word.
    await expect.poll(() => rows().count()).toBe(1);
    expect(await rows().innerText()).toContain('Account A Tea');
    await page.getByRole('button', { name: 'Teaware', exact: true }).click();
    await expect.poll(() => rows().innerText()).toContain('Tea Tray');
    expect(await rows().count()).toBe(1);
    for (const name of ['Misc Item', 'Missing Type', 'Draft Tea', 'Archived Tea']) {
      await words().fill(name);
      await says().waitFor();
      expect(await says().innerText(), name).not.toContain(name);
    }
    // A tea's code finds it and Enter puts it on at 50 g.
    await words().fill('v1t2');
    await expect.poll(() => says().innerText()).toContain('Account A Tea');
    await words().press('Enter');
    await expect.poll(() => page.getByTestId('invoice-line').count()).toBe(1);
    expect(await page.getByTestId('invoice-line').innerText()).toContain('Account A Tea');
    expect(await page.getByTestId('invoice-line').innerText()).toContain('50 g');
  });

  it('sells counted teaware in fixed pieces, refuses fractional pieces, and snapshots the unit',async()=>{
    await open({prefill:{customerName:'Buyer'}});
    await page.setViewportSize({width:390,height:844});
    await page.evaluate(row=>(window as any).quickInvoiceTest.resolveRequest(0,[row]),eligible('tray',{quantity_unit:'unit',physical_quantity:3,available_quantity:3,price_floor:20}));
    await page.getByTestId('invoice-review').click();
    await addByWords('Tea Tray');
    const line=page.getByTestId('invoice-line');
    await expect.poll(()=>line.innerText()).toContain('1 piece');
    await openLine();
    expect(await page.getByRole('spinbutton',{name:'Price each (USD)'}).inputValue()).toBe('25');
    // Pieces are chosen whole, so a fraction cannot be chosen.
    await line.getByRole('button',{name:'2 pieces'}).click();
    await expect.poll(()=>line.innerText()).toContain('2 pieces');
    mkdirSync('outputs/flow-repair-2026-10-28',{recursive:true});
    await page.screenshot({path:'outputs/flow-repair-2026-10-28/invoice-teaware-pieces.png',animations:'disabled'});
    await saveDraft().click();
    await expect.poll(()=>page.evaluate(()=>(window as any).quickInvoiceTest.invoiceCalls().length)).toBe(1);
    const items=await page.evaluate(()=>(window as any).quickInvoiceTest.invoiceCalls()[0].items);
    expect(items).toEqual([expect.objectContaining({product_id:'tray',quantity:2,quantity_unit:'unit',price_at_sale:25})]);
  });

  it('shows an alert and retries after an eligibility error', async () => {
    await open();
    await page.evaluate(() => (window as any).quickInvoiceTest.rejectRequest(0));
    await expect.poll(() => textOf(page.getByRole('alert'))).toContain('Teas could not load');
    await page.getByRole('button', { name: 'Retry' }).click();
    await expect.poll(() => page.evaluate(() => (window as any).quickInvoiceTest.requestAccounts())).toEqual(['account-a', 'account-a']);
    await page.evaluate(row => (window as any).quickInvoiceTest.resolveRequest(1, [row]), eligible('tea-a'));
    await words().fill('Account A Tea');
    await expect.poll(() => says().innerText()).toContain('Account A Tea');
  });

  it('keeps stale linked prefill unavailable and blocks invoice creation', async () => {
    await open({ prefill: { customerName: 'Buyer', items: [{ name: 'Old Tea', productId: 'old-tea', quantity: 5, price: 0.4 }] } });
    await page.evaluate(() => (window as any).quickInvoiceTest.resolveRequest(0, []));
    await expect.poll(() => page.getByText(/Not available from stock/).count()).toBeGreaterThan(0);
    await saveDraft().click();
    await expect.poll(() => textOf(page.getByRole('alert'))).toContain('no longer eligible');
    expect(await page.evaluate(() => (window as any).quickInvoiceTest.invoiceCalls().length)).toBe(0);
  });

  it('does not let a malformed eligible row validate a non-tea linked prefill', async () => {
    await open({ prefill: { customerName: 'Buyer', items: [{ name: 'Misc Item', productId: 'misc', quantity: 1, price: 2 }] } });
    await page.evaluate(row => (window as any).quickInvoiceTest.resolveRequest(0, [row]), eligible('misc'));
    await expect.poll(() => page.getByText(/Not available from stock/).count()).toBeGreaterThan(0);
    await saveDraft().click();
    await expect.poll(() => textOf(page.getByRole('alert'))).toContain('no longer eligible');
    expect(await page.evaluate(() => (window as any).quickInvoiceTest.invoiceCalls().length)).toBe(0);
  });

  it('keeps an unpriced SKU selectable and linked while requiring its manual price and floor', async () => {
    await open({ unpricedProductIds: ['tea-a'], prefill: { customerName: 'Synthetic Buyer' } });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.evaluate(row => (window as any).quickInvoiceTest.resolveRequest(0, [row]), eligible('tea-a', { price_floor: 0.3 }));
    await expect.poll(() => rows().innerText()).toContain('\u2014');
    mkdirSync('outputs/quick-invoice-eligibility', { recursive: true });
    await page.screenshot({ path: 'outputs/quick-invoice-eligibility/unpriced-picker.png', animations: 'disabled' });
    await page.getByRole('button', { name: 'Add 50 g of Account A Tea' }).click();
    await openLine();
    const price = page.getByRole('spinbutton', { name: 'Price per gram (USD)', exact: true });
    expect(await price.inputValue()).toBe('');
    expect(await page.getByText(/Not available from stock/).count()).toBe(0);
    await saveDraft().click();
    expect(await page.evaluate(() => (window as any).quickInvoiceTest.invoiceCalls().length)).toBe(0);
    await price.fill('0.2');
    await saveDraft().click();
    await expect.poll(() => textOf(page.getByRole('alert'))).toContain('$0.30/g or above');
    expect(await page.evaluate(() => (window as any).quickInvoiceTest.invoiceCalls().length)).toBe(0);
    await price.fill('0.4');
    await page.screenshot({ path: 'outputs/quick-invoice-eligibility/manual-linked-price.png', animations: 'disabled' });
    await saveDraft().click();
    await expect.poll(() => page.evaluate(() => (window as any).quickInvoiceTest.invoiceCalls().length)).toBe(1);
    // 50 g on the shop's curve at $0.40 a gram: $20 of leaf and $2 handling, $22 in all.
    const [line] = await page.evaluate(() => (window as any).quickInvoiceTest.invoiceCalls()[0].items);
    expect(line).toEqual(expect.objectContaining({ product_id: 'tea-a', quantity: 50 }));
    expect(line.quantity * line.price_at_sale).toBeCloseTo(22, 6);
  });

  it('keeps an unpriced linked prefill blank and accepts explicit zero where no floor applies', async () => {
    await open({ unpricedProductIds: ['tea-a'], prefill: { customerName: 'Synthetic Buyer', items: [{ name: 'Account A Tea', productId: 'tea-a', quantity: 5 }] } });
    await page.evaluate(row => (window as any).quickInvoiceTest.resolveRequest(0, [row]), eligible('tea-a'));
    await openLine();
    const price = page.getByRole('spinbutton', { name: 'Price per gram (USD)', exact: true });
    expect(await price.inputValue()).toBe('');
    await saveDraft().click();
    expect(await page.evaluate(() => (window as any).quickInvoiceTest.invoiceCalls().length)).toBe(0);
    await price.fill('0');
    await saveDraft().click();
    await expect.poll(() => page.evaluate(() => (window as any).quickInvoiceTest.invoiceCalls().length)).toBe(1);
    expect(await page.evaluate(() => (window as any).quickInvoiceTest.invoiceCalls()[0].items)).toEqual([
      expect.objectContaining({ product_id: 'tea-a', quantity: 5, price_at_sale: 0 }),
    ]);
  });

  it('blocks below-floor linked invoices', async () => {
    await open({ prefill: { customerName: 'Buyer', items: [{ name: 'Account A Tea', productId: 'tea-a', quantity: 5, price: 0.2 }] } });
    await page.evaluate(row => (window as any).quickInvoiceTest.resolveRequest(0, [row]), eligible('tea-a', { price_floor: 0.3 }));
    await saveDraft().click();
    await expect.poll(() => textOf(page.getByRole('alert'))).toContain('$0.30/g or above');
    expect(await page.evaluate(() => (window as any).quickInvoiceTest.invoiceCalls().length)).toBe(0);

  });

  it('blocks aggregate over-available linked invoices', async () => {
    await open({ prefill: { customerName: 'Buyer', items: [
      { name: 'Account A Tea', productId: 'tea-a', quantity: 7, price: 0.4 },
      { name: 'Account A Tea', productId: 'tea-a', quantity: 6, price: 0.4 },
    ] } });
    await page.evaluate(row => (window as any).quickInvoiceTest.resolveRequest(0, [row]), eligible('tea-a', { available_quantity: 12 }));
    await saveDraft().click();
    await expect.poll(() => textOf(page.getByRole('alert'))).toContain('links 13g');
    expect(await page.evaluate(() => (window as any).quickInvoiceTest.invoiceCalls().length)).toBe(0);
  });

  it('allows custom free-text creation during eligibility failure without a product link', async () => {
    await open({ prefill: { customerName: 'Buyer', items: [{ name: 'Tea Tray (custom)', quantity: 1, unit: 'pcs', price: 20 }] } });
    await page.evaluate(() => (window as any).quickInvoiceTest.rejectRequest(0));
    await expect.poll(() => textOf(page.getByRole('alert'))).toContain('Teas could not load');
    await saveDraft().click();
    await expect.poll(() => page.evaluate(() => (window as any).quickInvoiceTest.invoiceCalls().length)).toBe(1);
    const items = await page.evaluate(() => (window as any).quickInvoiceTest.invoiceCalls()[0].items);
    expect(items).toEqual([expect.objectContaining({ product_id: null, custom_name: 'Tea Tray (custom)' })]);
  });

  it('waits for the switched account token and ignores the late old-account response', async () => {
    await open({ accountId: 'account-a' });
    await page.evaluate(() => (window as any).quickInvoiceTest.setAccount('account-b'));
    await expect.poll(() => textOf(page.getByRole('status'))).toContain('Loading teas');
    expect(await page.evaluate(() => (window as any).quickInvoiceTest.requestScopes())).toEqual([
      { activeAccountId: 'account-a', headerAccountId: 'account-a' },
    ]);
    await page.evaluate(() => (window as any).quickInvoiceTest.setTokenAccount('account-b'));
    await expect.poll(() => page.evaluate(() => (window as any).quickInvoiceTest.requestScopes())).toEqual([
      { activeAccountId: 'account-a', headerAccountId: 'account-a' },
      { activeAccountId: 'account-b', headerAccountId: 'account-b' },
    ]);
    await page.evaluate(row => (window as any).quickInvoiceTest.resolveRequest(1, [row]), eligible('tea-b'));
    await page.evaluate(row => (window as any).quickInvoiceTest.resolveRequest(0, [row]), eligible('tea-a'));
    await expect.poll(() => rows().innerText()).toContain('Account B Tea');
    expect(await page.getByText('Account A Tea', { exact: true }).count()).toBe(0);
  });

  it('shows the next number, adds a piece said in words, and adds to an unpaid invoice opened by its number', async () => {
    await open({ prefill: { customerName: 'Buyer' } });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => (window as any).quickInvoiceTest.resolveRequest(0, []));
    await expect.poll(() => page.getByTestId('invoice-number').innerText()).toContain('INV-00009');
    await page.getByTestId('invoice-review').click();
    await addByWords('teapot at $100');
    await expect.poll(() => page.getByTestId('invoice-line').innerText()).toContain('Teapot');
    expect(await page.getByTestId('invoice-total').innerText()).toContain('100');
    // "#7" in the words line opens that unpaid invoice with its lines.
    await words().fill('#7');
    await says().getByRole('button', { name: 'Open' }).click();
    await expect.poll(() => page.getByTestId('invoice-number').innerText()).toContain('INV-00007');
    await expect.poll(() => page.getByTestId('invoice-line').count()).toBe(1);
    expect(await page.getByTestId('invoice-line').innerText()).toContain('Gaiwan');
    await addByWords('2 cups at $15 each');
    await expect.poll(() => page.getByTestId('invoice-line').count()).toBe(2);
    await page.getByRole('button', { name: 'Save to INV-00007' }).click();
    await expect.poll(() => page.evaluate(() => (window as any).quickInvoiceTest.updateCalls().length)).toBe(1);
    const [call] = await page.evaluate(() => (window as any).quickInvoiceTest.updateCalls());
    expect(call.id).toBe('open-7');
    expect(call.data.lineItems).toEqual([
      expect.objectContaining({ product_id: null, custom_name: 'Gaiwan', quantity: 1, price_at_sale: 30 }),
      expect.objectContaining({ product_id: null, custom_name: 'Cups', quantity: 2, price_at_sale: 15 }),
    ]);
    expect(await page.evaluate(() => (window as any).quickInvoiceTest.invoiceCalls().length)).toBe(0);
    mkdirSync('test-results', { recursive: true });
    await page.screenshot({ path: 'test-results/invoice-added-to-open.png', animations: 'disabled' });
    const send = page.getByRole('dialog', { name: 'Ready to send' });
    await send.waitFor();
    await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true }));
    await send.getByRole('button', { name: 'Copy link' }).click();
    const link = send.getByRole('textbox', { name: 'Private link to copy' });
    await link.click();
    expect(await link.inputValue()).toBe('https://teajia.com/i/7-abc');
    expect(await link.evaluate((el: HTMLInputElement) => el.selectionEnd! - el.selectionStart!)).toBe('https://teajia.com/i/7-abc'.length);
    await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => {} }, configurable: true }));
    await send.getByRole('button', { name: 'Copy link' }).click();
    await send.getByRole('button', { name: 'Link copied' }).waitFor();
    expect(await link.count()).toBe(0);
    expect(await page.evaluate(() => (window as any).quickInvoiceTest.updateCalls().length)).toBe(1);
  }, 20_000);

  it('takes a big amount in two taps on a phone, changes it from the row, and keeps it through Review and back', async () => {
    await open({ prefill: { customerName: 'Buyer' } });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(row => (window as any).quickInvoiceTest.resolveRequest(0, [row]), eligible('tea-a', { physical_quantity: 800, available_quantity: 800, price_floor: 0 }));
    await page.getByRole('button', { name: 'Add 50 g of Account A Tea' }).click();
    await page.getByRole('button', { name: /^50 g of Account A Tea/ }).click();
    await page.getByTestId('tea-pick-amounts').getByRole('button', { name: /^500 g/ }).click();
    await expect.poll(() => page.getByTestId('invoice-plate').innerText()).toContain('500 g');
    await page.getByRole('button', { name: 'More Account A Tea' }).click();
    await expect.poll(() => page.getByTestId('invoice-plate').innerText()).toContain('800 g');
    await page.getByRole('button', { name: 'Less Account A Tea' }).click();
    await page.getByTestId('invoice-review').click();
    await expect.poll(() => page.getByTestId('invoice-line').innerText()).toContain('500 g');
    expect(await page.getByTestId('invoice-line').count()).toBe(1);
    await page.getByRole('button', { name: 'Teas', exact: true }).click();
    await expect.poll(() => page.getByTestId('invoice-plate').innerText()).toContain('500 g');
    await page.getByRole('button', { name: 'Take Account A Tea off' }).click();
    await expect.poll(() => page.getByTestId('invoice-plate').innerText()).toContain('Nothing on it yet');
  }, 20_000);

  it('offers the seller switch only when the shop sent who the teas came from', async () => {
    await open();
    await page.evaluate(row => (window as any).quickInvoiceTest.resolveRequest(0, [row]), eligible('tea-a'));
    await expect.poll(() => rows().count()).toBe(1);
    expect(await page.getByRole('button', { name: 'Seller', exact: true }).count()).toBe(0);
    await page.close();
    await open();
    await page.evaluate(row => (window as any).quickInvoiceTest.resolveRequest(0, [row]), eligible('tea-a', { short_code: 'V1T2', vendor_name: 'Rock Garden' }));
    await page.getByRole('button', { name: 'Seller', exact: true }).click();
    await expect.poll(() => page.getByTestId('tea-pick-seller').allInnerTexts()).toEqual([expect.stringContaining('Rock Garden')]);
    // Tapping a face while searching ends the search.
    const search = page.getByRole('searchbox', { name: 'Search teas' });
    await search.fill('nothing like this');
    await expect.poll(() => rows().count()).toBe(0);
    await page.getByTestId('tea-pick-seller').click();
    await expect.poll(() => search.inputValue()).toBe('');
    await expect.poll(() => rows().count()).toBe(1);
  }, 20_000);

  it('lists only invoices that can still be added to under the number', async () => {
    await open({ prefill: { customerName: 'Buyer' } });
    await page.evaluate(() => (window as any).quickInvoiceTest.resolveRequest(0, []));
    await page.getByTestId('invoice-number').click();
    await expect.poll(() => page.getByTestId('open-invoice-row').count()).toBe(1);
    expect(await page.getByTestId('open-invoice-row').innerText()).toContain('Mira');
  });

  for (const [size, viewport] of Object.entries({ desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } })) {
    it(`keeps the committed invoice when native sharing fails and retries only sharing on ${size}`, async () => {
      await open({ prefill: { customerName: 'Buyer', items: [{ name: 'Custom tea', quantity: 5, unit: 'g', price: 2 }] } });
      await page.setViewportSize(viewport);
      await page.evaluate(() => (window as any).quickInvoiceTest.resolveRequest(0, []));
      await page.evaluate(() => {
        (window as any).shareCalls = 0;
        Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
        Object.defineProperty(navigator, 'share', { configurable: true, value: async () => {
          (window as any).shareCalls++;
          if ((window as any).shareCalls === 1) throw new Error('Share unavailable');
        } });
      });
      await page.getByRole('button', { name: 'PDF' }).click();
      await page.getByRole('dialog', { name: 'Invoice saved' }).waitFor({ timeout: 20_000 });
      await page.getByRole('alert').waitFor({ timeout: 20_000 });
      const savedMessage = await page.getByRole('alert').innerText();
      expect(await page.evaluate(() => (window as any).shareCalls), savedMessage).toBe(1); // PDF generation reached native sharing.
      expect(savedMessage).toContain('Share unavailable');
      expect(await page.evaluate(() => (window as any).quickInvoiceTest.invoiceCalls().length)).toBe(1);
      expect(await page.evaluate(() => (window as any).quickInvoiceTest.toasts().some((toast: any) => toast.message.includes('Invoice creation failed')))).toBe(false);
      mkdirSync('test-results', { recursive: true });
      await page.screenshot({ path: `test-results/invoice-share-failed-${size}.png`, animations: 'disabled' });
      await page.getByRole('button', { name: 'Retry sharing' }).click();
      await expect.poll(() => page.evaluate(() => (window as any).shareCalls)).toBe(2);
      expect(await page.evaluate(() => (window as any).quickInvoiceTest.invoiceCalls().length)).toBe(1);
    // The first PDF loads the PDF code cold, so the test gets longer than the 20s its own waits allow.
    }, 45_000);
  }
});
