import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser, type Page } from 'playwright';
import { createServer, type ViteDevServer } from 'vite';

/**
 * Item 4: a cost refusal must reach the operator in plain words, and nothing
 * catches it if that call is quietly removed. This drives the actual bulk
 * intake flow in a real browser (file upload, "Add to inventory" click, the
 * server's skipped-row response) and asserts on the toast that lands, so
 * deleting the `plainCostWords(...)` call at this call site fails this test.
 */
let server: ViteDevServer; let browser: Browser; let page: Page; let origin: string;
const plans=new Map<string,any>();
const drafts=new Map<string,any>();
const operationCalls: Array<{ kind: string; payload: any }> = [];
let purchaseFailures = 0;
let getFailures = 0;
let purchaseReview=false;
let bulkResult: any = { inserted: 1, skipped: 0, results: [] };

beforeAll(async () => {
  server = await createServer({
    root: process.cwd(), cacheDir:`/tmp/teajia-intake-test-${process.pid}`, logLevel: 'silent', server: { host: '127.0.0.1', port: 0, strictPort: false },
    plugins: [{
      name: 'intake-workspace-test-page',
      configureServer(vite) {
        vite.middlewares.use('/__intake-operations', (req, res) => {
          const send = (status: number, value: any) => { res.statusCode = status; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(value)); };
          let body = '';
          req.on('data', chunk => { body += chunk; });
          req.on('end', () => {
            const { kind, payload, id='test-import' } = JSON.parse(body);
            if (kind === 'configure') { if(payload.plan) plans.set('test-import',payload.plan);purchaseReview=payload.purchaseReview ?? purchaseReview; purchaseFailures = payload.purchaseFailures ?? purchaseFailures; getFailures = payload.getFailures ?? getFailures; bulkResult = payload.bulkResult ?? bulkResult; return send(200, {}); }
            if (kind === 'create') { const nextId=payload.idempotency_key?.startsWith('intake-corrections:') ? 'correction-import' : 'test-import'; if (!drafts.has(nextId)) drafts.set(nextId,{batch:{id:nextId,intake_revision:0},sources:[],items:[]}); return send(200,drafts.get(nextId)); }
            if (kind === 'list') return send(200, { imports: [...drafts.values()] });
            if (kind === 'draftGet') return send(200,drafts.get(id) || {batch:{id,intake_revision:0},sources:[],items:[]});
            if (kind === 'draftSave') { const draft=drafts.get(id) || {batch:{id,intake_revision:0},sources:[],items:[]}; if (payload.expectedRevision !== undefined && payload.expectedRevision !== draft.batch.intake_revision) return send(409,{error:'Revision conflict'}); draft.batch.intake_state=payload.state;draft.batch.intake_revision++;drafts.set(id,draft);return send(200,{intake_revision:draft.batch.intake_revision}); }
            if (kind === 'get') { if (getFailures-- > 0) return send(503, { error: 'Lookup unavailable' }); return plans.has(id) ? send(200, plans.get(id)) : send(404, { error: 'No plan' }); }
            if (kind === 'save') { const plan={id,account_id:'test-account',status:'pending',...payload};plans.set(id,plan);operationCalls.push({kind,payload});return send(200,plan); }
            if (kind === 'bulk') { operationCalls.push({ kind, payload }); return send(200,{...bulkResult,results:bulkResult.results?.length ? bulkResult.results.map((row:any,index:number)=>({...row,client_row_id:payload.products[index]?.client_row_id})) : payload.products.map((product:any,index:number)=>({client_row_id:product.client_row_id,status:'inserted',product_id:'product-'+index,ledger_id:'ledger-'+index}))}); }
            if (kind === 'purchase') { operationCalls.push({ kind, payload }); if (purchaseFailures-- > 0) return send(503, { error: 'Purchase record unavailable' }); return send(200, { id: 'purchase-1',receipt_review_required:purchaseReview }); }
            if (kind === 'complete') { operationCalls.push({ kind, payload }); plans.get(id).status = 'completed'; return send(200, { success: true }); }
            return send(400, { error: 'Unknown operation' });
          });
        });
        vite.middlewares.use('/__intake-workspace-test', async (_req, res) => {
          res.setHeader('Content-Type', 'text/html');
          res.end(await vite.transformIndexHtml('/__intake-workspace-test',
            '<div id="root"></div><script type="module" src="/src/admin/views/IntakeWorkspace.behavior.harness.tsx"></script>'));
        });
      },
    }],
  });
  await server.listen();
  const address = server.httpServer!.address();
  if (!address || typeof address === 'string') throw new Error('Missing test port');
  origin = `http://127.0.0.1:${address.port}`;
  browser = await chromium.launch({ headless: true });
  // Warm the fixture graph before timing the first interaction.
  const first = await browser.newPage();
  await first.goto(`${origin}/__intake-workspace-test`);
  await first.waitForFunction(() => Boolean((window as any).intakeWorkspaceTest));
  await first.close();
}, 30_000);

afterAll(async () => { await browser?.close(); await server?.close(); }, 30_000);
afterEach(async () => { await page?.close(); });

async function open(setup?: (page: Page) => Promise<void>, entry = '/admin/intake', hasTouch = false) {
  plans.clear();
  drafts.clear();
  operationCalls.length = 0;
  purchaseFailures = getFailures = 0;
  purchaseReview = false;
  bulkResult = { inserted: 1, skipped: 0, results: [] };
  page = await browser.newPage({ hasTouch });
  await page.goto(`${origin}/__intake-workspace-test`);
  await page.waitForFunction(() => Boolean((window as any).intakeWorkspaceTest));
  await setup?.(page);
  await page.evaluate(path => (window as any).intakeWorkspaceTest.mount(path), entry);
}

async function calls() {
  return structuredClone(operationCalls);
}

describe('Intake draft recovery', () => {
  const existing = {
    batch: { id: 'earlier', title: 'Mountain harvest', intake_revision: 3 },
    sources: [], groups: [],
    items: [{ id: 'row', review_state: 'pending', name: 'Mountain tea', category: 'tea', parsed_data: { type: 'Oolong' } }],
  };
  const empty = {
    version: 1, savedAt: 100, sources: [], items: [], batchId: null,
    pendingPurchaseRecords: [], rowErrors: {}, shippingTotal: 0, shippingCurrency: '', savePurchaseRecord: true,
  };
  it('opens without creating anything and resumes only the chosen draft', async () => {
    await open(async page => {
      await page.setViewportSize({ width: 320, height: 568 });
      drafts.set('earlier', existing);
      drafts.set('empty', { batch: { id: 'empty', title: 'Intake', intake_state: empty }, items: [], sources: [], groups: [] });
      await page.evaluate(blank => {
        localStorage.setItem('teajia:intake:no-account:no-user:new', JSON.stringify(blank));
      }, empty);
    });
    const resume = page.getByRole('button', { name: /Mountain harvest/ });
    await resume.waitFor({ state: 'visible', timeout: 3000 });
    expect(drafts.has('test-import')).toBe(false);
    expect(await page.getByRole('button', { name: /Intake 0 items/i }).count()).toBe(0);
    await resume.click();
    await expect.poll(() => page.getByRole('textbox', { name: 'English name' }).count()).toBe(1);
    expect(await page.getByRole('textbox', { name: 'English name' }).inputValue()).toBe('Mountain tea');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });

  it('recovers a failed read before allowing a save into that import', async () => {
    const writes: unknown[] = [];
    await open(async page => {
      drafts.set('earlier', existing);
      let interrupt = true;
      await page.route('**/__intake-operations', route => {
        const { kind, payload } = route.request().postDataJSON();
        if (kind === 'draftGet' && interrupt) {
          interrupt = false;
          return route.fulfill({ status: 503, json: { error: 'Interrupted' } });
        }
        if (kind === 'draftSave') writes.push(payload);
        return route.continue();
      });
    }, '/admin/intake?importId=earlier');
    await expect.poll(() => page.getByRole('alert').count()).toBe(1);
    expect(await page.getByRole('button', { name: /Save now|Browse files/ }).count()).toBe(0);
    expect(writes).toEqual([]);
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect.poll(() => page.getByRole('textbox', { name: 'English name' }).count()).toBe(1);
    expect(await page.getByRole('textbox', { name: 'English name' }).inputValue()).toBe('Mountain tea');
    await page.getByRole('button', { name: 'Save now' }).click();
    await expect.poll(() => writes[0]).toMatchObject({ expectedRevision: 3, state: { items: [{ givenName: 'Mountain tea' }] } });
  });

  it('keeps the chosen file and request identity when starting a draft needs a retry', async () => {
    const keys: string[] = [];
    await open(async page => {
      await page.route('**/__intake-operations', route => {
        const { kind, payload } = route.request().postDataJSON();
        if (kind === 'create') {
          keys.push(payload.idempotency_key);
          if (keys.length === 1) return route.fulfill({ status: 503, json: { error: 'Interrupted' } });
        }
        return route.continue();
      });
    });
    await page.setInputFiles('input[type="file"]', { name: 'orchard.csv', mimeType: 'text/csv', buffer: Buffer.from('Product Name,Type\nOrchard tea,Oolong\n') });
    await expect.poll(() => page.getByRole('button', { name: 'Try again' }).count()).toBe(1);
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect.poll(() => page.getByRole('textbox', { name: 'English name' }).count()).toBe(1);
    expect(await page.getByRole('textbox', { name: 'English name' }).getAttribute('placeholder')).toBe('Orchard tea');
    expect(keys[0]).toBeTruthy();
    expect(keys).toEqual([keys[0], keys[0]]);
  });

  it('keeps the submitted rows and batch frozen while saving the inventory request', async () => {
    let release!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    let saving = false;
    await open(async page => {
      await page.route('**/__intake-operations', async route => {
        if (route.request().postDataJSON().kind === 'save') {
          saving = true;
          await held;
        }
        await route.continue();
      });
    });
    await page.setInputFiles('input[type=file]', {
      name: 'single.csv', mimeType: 'text/csv',
      buffer: Buffer.from('Product Name,Type,Cost Amount,Cost Currency,Quantity Purchased,Stock\nMisty tea,Oolong,12,USD,50,50\n'),
    });
    await page.getByRole('button', { name: 'Add 1 to inventory' }).click();
    try {
      await expect.poll(() => saving).toBe(true);
      for (const control of [
        page.getByRole('button', { name: 'Clear all' }),
        page.getByRole('button', { name: 'Map columns' }),
        page.getByRole('button', { name: 'Purchase record' }),
        page.getByRole('combobox', { name: 'Intake batch' }),
        page.getByRole('textbox', { name: 'English name' }),
      ]) expect(await control.isDisabled()).toBe(true);
      expect(drafts.get('test-import').batch.intake_state.items).toHaveLength(1);
    } finally { release(); }
    await expect.poll(() => operationCalls.filter(call => call.kind === 'complete')).toHaveLength(1);
    const saved = operationCalls.find(call => call.kind === 'save')!.payload;
    const sent = operationCalls.filter(call => call.kind === 'bulk');
    expect(sent).toHaveLength(1);
    expect(sent[0].payload.products).toEqual(saved.products);
  });

  it('refreshes the batch list when the create reply is lost before adding inventory', async () => {
    await open();
    await page.setInputFiles('input[type=file]', {
      name: 'batch.csv', mimeType: 'text/csv',
      buffer: Buffer.from('Product Name,Type,Cost Amount,Cost Currency\nMisty tea,Oolong,12,USD\n'),
    });
    const add = page.getByRole('button', { name: 'Add 1 to inventory' });
    await page.getByRole('button', { name: 'New', exact: true }).click();
    await page.getByRole('textbox', { name: 'New batch name' }).fill('May shipment');
    await page.getByRole('button', { name: 'Create', exact: true }).click();
    await page.getByText(/Couldn’t confirm the new batch/).waitFor();
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    const batch = page.getByRole('combobox', { name: 'Intake batch' });
    await expect.poll(() => batch.locator('option').allTextContents()).toContain('May shipment');
    await batch.selectOption('may');
    await add.click();
    await expect.poll(() => operationCalls.find(call => call.kind === 'save')?.payload.batch_id).toBe('may');
    expect(await page.evaluate(() => (window as any).intakeWorkspaceTest.createdBatches())).toBe(1);
  });

  it('only stages photos still in the import when a slow extraction finishes', async () => {
    await open(async () => { drafts.set('earlier', existing); });
    const upload = page.locator('input[type=file]');
    const photo = (name: string) => ({ name, mimeType: 'image/png', buffer: Buffer.from('test-image') });
    await upload.setInputFiles([photo('discard.png'), photo('keep.png')]);
    const reading = page.getByText('Reading the photo…');
    await expect.poll(() => reading.count()).toBe(2);
    const resume = page.getByRole('button', { name: /Mountain harvest/ });
    await resume.waitFor();
    expect(await resume.isDisabled()).toBe(true);
    await page.getByRole('button', { name: 'Remove discard.png' }).click();
    await page.evaluate(() => (window as any).intakeWorkspaceTest.finishPhotos());
    await page.getByText(/Details extracted/).waitFor();
    expect(await resume.isEnabled()).toBe(true);
    const names = page.getByRole('textbox', { name: 'English name' });
    expect(await names.evaluateAll(els => els.map(el => (el as HTMLInputElement).value))).toEqual(['keep.png']);
    await upload.setInputFiles(photo('later.png'));
    await reading.waitFor();
    expect(await page.getByRole('button', { name: /Add 1 to inventory/ }).isDisabled()).toBe(true);
    await page.getByRole('button', { name: 'Clear all' }).click();
    await page.evaluate(() => (window as any).intakeWorkspaceTest.finishPhotos());
    await upload.setInputFiles(photo('replacement.png'));
    await reading.waitFor();
    await page.evaluate(() => (window as any).intakeWorkspaceTest.finishPhotos());
    await page.getByText(/Details extracted/).waitFor();
    expect(await names.evaluateAll(els => els.map(el => (el as HTMLInputElement).value))).toEqual(['replacement.png']);
    expect(operationCalls).toEqual([]);
  });

  it('keeps touch controls reachable and restores focus and cost when the editor is cancelled', async () => {
    await open(undefined, '/admin/intake', true);
    await page.setViewportSize({ width: 320, height: 568 });
    await page.setInputFiles('input[type=file]', {
      name: 'incoming.csv', mimeType: 'text/csv',
      buffer: Buffer.from('Product Name,Type,Cost Amount,Cost Currency\nOrchard tea,Oolong,0,USD\n'),
    });
    const mapping = page.getByRole('button', { name: 'Map columns' });
    await mapping.click();
    const productName = page.getByLabel('Map Product Name');
    await productName.click({ trial: true });
    expect((await productName.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.keyboard.press('Escape');
    await expect.poll(() => mapping.evaluate(el => el === document.activeElement)).toBe(true);
    const details = page.getByRole('button', { name: 'Edit details' });
    await details.click();
    await page.getByRole('spinbutton', { name: /Total purchase cost/ }).fill('49');
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
    await expect.poll(() => details.evaluate(el => el === document.activeElement)).toBe(true);
    await page.getByText('0 USD', { exact: true }).first().waitFor();
    expect(await page.getByRole('combobox', { name: 'Intake batch' }).count()).toBe(1);
    const add = page.getByRole('button', { name: 'Add 1 to inventory' });
    for (const [width, height] of [[320, 568], [390, 844], [667, 320], [1280, 800]]) {
      await page.setViewportSize({ width, height });
      await add.click({ trial: true });
      const box = (await add.boundingBox())!;
      expect(box.y + box.height).toBeLessThanOrEqual(height);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    expect(operationCalls).toEqual([]);
  });

  it('keeps a spreadsheet sample selection and a zero cost through mapping, reload and submission', async () => {
    await open();
    await page.setViewportSize({ width: 320, height: 568 });
    await page.setInputFiles('input[type=file]', {
      name: 'sample.csv', mimeType: 'text/csv',
      buffer: Buffer.from('Product Name,Type,Cost Amount,Cost Currency,Quantity Purchased,Stock,Source\nOrchard tea,Oolong,0,USD,50,50,Chen\n'),
    });
    const samples = page.getByRole('button', { name: 'Sample', exact: true });
    await samples.first().click();
    await expect.poll(() => samples.evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-pressed')))).toEqual(['true', 'true']);
    const name = page.getByRole('textbox', { name: 'English name' });
    await name.fill('Edited tea');
    await page.getByRole('button', { name: 'Map columns' }).click();
    await page.getByLabel('Map Source', { exact: true }).selectOption('vendor');
    await page.getByRole('button', { name: 'Apply mapping' }).click();
    expect(await name.inputValue()).toBe('Edited tea');
    await page.getByRole('button', { name: 'Save now' }).click();
    await expect.poll(() => drafts.get('test-import')?.batch.intake_state?.items[0]).toMatchObject({
      inventoryPurpose: 'sample', vendor: 'Chen', costAmount: 0, givenName: 'Edited tea',
    });
    await page.evaluate(() => (window as any).intakeWorkspaceTest.mount(false));
    await page.getByText('0 USD', { exact: true }).first().waitFor();
    expect(await samples.last().getAttribute('aria-pressed')).toBe('true');
    await page.getByRole('button', { name: 'Add 1 to inventory' }).click();
    await expect.poll(() => operationCalls.find(call => call.kind === 'save')?.payload.products[0])
      .toMatchObject({ inventory_purpose: 'sample', is_personal: false, cost_amount: 0, cost_currency: 'USD' });
  });
});

describe('IntakeWorkspace cost refusal in plain words', () => {
  it('shows the operator plain words, not the raw server marker, when a line is skipped for its cost', async () => {
    await open();
    await page.evaluate(() => (window as any).intakeWorkspaceTest.setBulkCreateResult({
      inserted: 0, skipped: 1,
      results: [{ status: 'skipped', reason: 'cost_amount (missing: amount)' }],
    }));

    const csv = 'Product Name,Type\nTest Tea,Oolong\n';
    await page.setInputFiles('input[type="file"]', {
      name: 'intake.csv', mimeType: 'text/csv', buffer: Buffer.from(csv),
    });
    await expect.poll(() => page.getByRole('button', { name: /to inventory/ }).count(),
      { message: 'the row never staged, so the commit button never appeared' }).toBeGreaterThan(0);
    await page.getByRole('button', { name: /to inventory/ }).click();

    await expect.poll(() => page.getByText(
      'What did this cost? Enter the price, or 0 if it was a gift.', { exact: false },
    ).count(), { message: 'the operator-facing plain-words sentence never reached the toast' }).toBeGreaterThan(0);
    await expect.poll(()=>page.getByRole('button', {name:/Add 1 to inventory/}).count()).toBe(1);
    expect(await page.evaluate(() => (window as any).intakeWorkspaceTest.abandonCalls())).toBe(1);
    expect(drafts.get('correction-import').batch.intake_state.items).toHaveLength(1);
    expect(await page.getByText('(missing: amount)').count(),
      'the raw server marker leaked onto the screen instead of the plain-words sentence').toBe(0);
  });

  it('resumes a saved import after reload with the same inventory label and purchase key', async () => {
    await open();
    await page.evaluate(async () => {
      await (window as any).intakeWorkspaceTest.setBulkCreateResult({ inserted: 1, skipped: 0, results: [] });
      await (window as any).intakeWorkspaceTest.failPurchase();
    });
    const csv = 'Product Name,Type,Cost Amount,Cost Currency,Vendor,Quantity Purchased\nTest Tea,Oolong,5,USD,Lin,10\n';
    await page.setInputFiles('input[type="file"]', { name: 'intake.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
    await page.getByRole('button', { name: /Add 1 to inventory/ }).click();
    await page.getByRole('button', { name: 'Resume import' }).waitFor();
    expect((await calls()).map(call => call.kind)).toEqual(['save', 'bulk', 'purchase']);
    expect(await page.evaluate(() => (window as any).intakeWorkspaceTest.abandonCalls())).toBe(0);
    await page.reload();
    await page.waitForFunction(() => Boolean((window as any).intakeWorkspaceTest));
    await page.evaluate(() => (window as any).intakeWorkspaceTest.mount('/admin/intake?importId=test-import'));
    await page.getByRole('button', { name: 'Resume import' }).waitFor();
    expect(await page.getByRole('button', { name: 'Clear all' }).count()).toBe(0);
    await page.getByRole('button', { name: 'Resume import' }).click();
    await expect.poll(async () => (await calls()).filter(call => call.kind === 'complete').length).toBe(1);
    const all = await calls();
    expect(all.map(call => call.kind)).toEqual(['save', 'bulk', 'purchase', 'purchase', 'complete']);
    expect(all.filter(call => call.kind === 'bulk').map(call => call.payload.receiptLabel)).toEqual(['Intake test-import part 1']);
    const purchases=all.filter(call=>call.kind==='purchase');
    expect(purchases[0].payload.idempotency_key).toBe(purchases[1].payload.idempotency_key);
    expect(purchases[0].payload).toEqual(purchases[1].payload);
    await expect.poll(() => page.evaluate(() => (window as any).intakeWorkspaceTest.abandonCalls())).toBe(1);
    await page.reload();
    await page.waitForFunction(() => Boolean((window as any).intakeWorkspaceTest));
    await page.evaluate(() => (window as any).intakeWorkspaceTest.mount('/admin/intake?importId=test-import'));
    await expect.poll(() => page.evaluate(() => (window as any).intakeWorkspaceTest.abandonCalls())).toBe(1);
    expect(await page.getByRole('button', { name: /to inventory/ }).count()).toBe(0);
    expect((await calls()).filter(call => call.kind === 'save')).toHaveLength(1);
  });

  it('blocks a new commit when the saved plan lookup fails, then allows a retry', async () => {
    await open();
    await page.locator('[data-plan-lookup="ready"]').waitFor();
    await page.evaluate(() => (window as any).intakeWorkspaceTest.failLookup());
    await page.reload();
    await page.waitForFunction(() => Boolean((window as any).intakeWorkspaceTest));
    await page.evaluate(() => (window as any).intakeWorkspaceTest.mount('/admin/intake?importId=test-import'));
    await page.getByRole('alert').filter({ hasText: 'Could not check this import' }).waitFor();
    expect(await page.getByRole('button', { name: /to inventory/ }).count()).toBe(0);
    await page.getByRole('button', { name: 'Try again' }).click();
    await page.getByRole('button', { name: 'Browse files' }).waitFor();
  });
  it('restores spreadsheet fields and shipping metadata after remounting the saved draft', async()=>{
    await open();
    await page.setInputFiles('input[type="file"]',{name:'costs.csv',mimeType:'text/csv',buffer:Buffer.from('Product Name,Type,Cost Amount,Cost Currency,Vendor,Quantity Purchased,Stock\nSaved Tea,Oolong,40,USD,Lin,100,100\n')});
    await page.getByRole('textbox', { name: 'English name' }).fill('Corrected Tea');
    await page.getByPlaceholder('Total',{exact:true}).fill('12');
    await page.getByRole('button',{name:'Save now'}).click();
    await expect.poll(()=>page.evaluate(()=>(window as any).intakeWorkspaceTest.savedDraft()?.items?.[0]?.givenName)).toBe('Corrected Tea');
    await page.evaluate(()=>(window as any).intakeWorkspaceTest.mount(false));
    await expect.poll(()=>page.getByRole('textbox', { name: 'English name' }).inputValue()).toBe('Corrected Tea');
    expect(await page.getByPlaceholder('Total',{exact:true}).inputValue()).toBe('12');
    const saved=await page.evaluate(()=>(window as any).intakeWorkspaceTest.savedDraft());
    expect(saved.items[0]).toMatchObject({costAmount:40,costCurrency:'USD',vendor:'Lin',quantityPurchased:100});
  });
  it('restores pending purchase follow-ups without re-adding inventory', async()=>{
    await open();
    await page.evaluate(()=>(window as any).intakeWorkspaceTest.failPurchase());
    await page.setInputFiles('input[type="file"]',{name:'costs.csv',mimeType:'text/csv',buffer:Buffer.from('Product Name,Type,Cost Amount,Cost Currency,Vendor,Quantity Purchased,Stock\nSaved Tea,Oolong,40,USD,Lin,100,100\n')});
    await page.getByRole('button',{name:/Add 1 to inventory/}).click();
    await page.getByRole('button',{name:'Resume import'}).waitFor();
    await page.evaluate(()=>(window as any).intakeWorkspaceTest.mount(false));
    await page.getByRole('button',{name:'Resume import'}).click();
    await expect.poll(async()=>(await calls()).filter(call=>call.kind==='complete').length).toBe(1);
    expect((await calls()).filter(call=>call.kind==='bulk')).toHaveLength(1);
    const purchases=(await calls()).filter(call=>call.kind==='purchase');
    expect(purchases).toHaveLength(2);
    expect(purchases[0].payload).toEqual(purchases[1].payload);
    const purchase=purchases[1].payload;
    expect(purchase.total_usd).toBe(40);
    expect(JSON.parse(purchase.items_json)[0]).toMatchObject({product_id:'product-0',quantity:100,unit:'g',total_cost:40,source_movement_id:'ledger-0'});
  });

  it('retains only rejected rows and their freight share while recording confirmed stock once',async()=>{
    await open();
    await page.evaluate(()=>(window as any).intakeWorkspaceTest.setBulkCreateResult({inserted:1,skipped:1,results:[
      {status:'inserted',product_id:'confirmed',ledger_id:'opening'},
      {status:'skipped',reason:'A product with this type and name already exists'},
    ]}));
    await page.setInputFiles('input[type="file"]',{name:'partial.csv',mimeType:'text/csv',buffer:Buffer.from('Given Name,Type,Cost Amount,Cost Currency,Vendor,Quantity Purchased,Stock\nFirst Tea,Oolong,40,USD,Lin,100,100\nSecond Tea,Oolong,30,USD,Lin,100,100\n')});
    await page.getByPlaceholder('Total',{exact:true}).fill('12');
    await page.getByRole('button',{name:/Add 2 to inventory/}).click();
    await expect.poll(()=>page.getByRole('button',{name:/Add 1 to inventory/}).count()).toBe(1);
    expect(await page.getByRole('textbox', { name: 'English name' }).inputValue()).toBe('Second Tea');
    expect(Number(await page.getByPlaceholder('Total',{exact:true}).inputValue())).toBe(6);
    const purchase=(await calls()).find(call=>call.kind==='purchase')!.payload;
    expect(purchase.total_usd).toBe(40);
    expect(JSON.parse(purchase.items_json)).toEqual([expect.objectContaining({product_id:'confirmed',source_movement_id:'opening',quantity:100,total_cost:40})]);
    const correction=drafts.get('correction-import').batch.intake_state;
    expect(correction.items).toHaveLength(1);expect(correction.committedRowIds).toHaveLength(1);
    await page.getByRole('button',{name:'Save now'}).click();
    await page.evaluate(()=>(window as any).intakeWorkspaceTest.mount('/admin/intake?importId=correction-import'));
    await expect.poll(()=>page.getByRole('textbox', { name: 'English name' }).inputValue()).toBe('Second Tea');
    expect((await calls()).filter(call=>call.kind==='bulk')).toHaveLength(1);
    await page.screenshot({path:'/tmp/teajia-intake-corrections-integrated.png',animations:'disabled'});
  });

  it('replays a legacy immutable plan unchanged and hands its pending purchase to review',async()=>{
    await open();
    const product={product_name:'Legacy tea',type:'Oolong',stock_grams:100,cost_amount:40,cost_currency:'USD'};
    const record={vendor_name:'Lin',items_json:JSON.stringify([{product_name:'Legacy tea',quantity:100,unit_price:40,currency:'USD'}]),status:'received'};
    await page.evaluate(async({product,record})=>{
      await (window as any).intakeWorkspaceTest.seedLegacyPlan({id:'test-import',status:'pending',batch_id:null,products:[product],purchase_records:[record]});
      (window as any).intakeWorkspaceTest.mount('/admin/intake?importId=test-import');
    },{product,record});
    await page.getByRole('button',{name:'Resume import'}).click();
    await page.getByText('Purchase review opened').waitFor();
    const all=await calls();
    expect(all.find(call=>call.kind==='bulk')!.payload.products).toEqual([product]);
    expect(all.find(call=>call.kind==='purchase')!.payload).toEqual({...record,idempotency_key:'intake:test-import:po:0'});
    expect(drafts.get('test-import').batch.intake_state.purchaseReviewIds).toEqual(['purchase-1']);
    expect(all.filter(call=>call.kind==='complete')).toHaveLength(1);
  });

  it('keeps caret navigation inside an edited product and retains a failed field for retry',async()=>{
    await open();
    await page.evaluate(()=>(window as any).intakeWorkspaceTest.mountEditor());
    const field=page.getByRole('textbox',{name:'Given name',exact:true});
    await field.fill('Clear Sky');await field.press('ArrowLeft');
    expect(await field.inputValue()).toBe('Clear Sky');
    await page.evaluate(()=>(window as any).intakeWorkspaceTest.failSave());
    await field.press('Tab');
    await page.getByRole('button',{name:'Retry save',exact:true}).waitFor();
    expect(await field.inputValue()).toBe('Clear Sky');
    await page.getByRole('button',{name:'Retry save',exact:true}).click();
    await expect.poll(()=>page.getByRole('button',{name:'Retry save',exact:true}).count()).toBe(0);
    expect(await field.inputValue()).toBe('Clear Sky');
  });

});
