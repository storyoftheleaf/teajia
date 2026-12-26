import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { injectAuth, mockInventoryApi, MOCK_PRODUCTS } from './helpers/inventoryMocks';

// Stock's "Needs you" (Adrian, 2026-12-25): what needs a decision, each row
// with its own button. What a tea is only missing is a word to filter by.
const shelf = MOCK_PRODUCTS.slice(0, 6).map((product, index) => ({ ...product, cost_amount: index === 1 ? null : product.cost_amount }));
const card = (id: string, name: string, over: Record<string, unknown> = {}) => ({
  id, name, category: 'tea', status: 'noted', vendorName: 'Hazel Wen', isSample: true, sampleState: 'received', sampleGrams: 12, ...over,
});

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).filter({ visible: true });

async function openNeeds(page: Page) {
  const saved: Array<Record<string, unknown>> = [];
  await page.route('**/api/**', route => route.fulfill({ json: [] }));
  await injectAuth(page);
  await mockInventoryApi(page);
  await page.route('**/api/products', route => route.fulfill({ json: shelf }));
  const cards = [
    card('came', 'Moonlight', { decision: 'selected' }), card('leaf', 'Peony'), card('tasted', 'Silver Tips', { tasting: { score: 8 } }),
  ];
  await page.route('**/api/compass/entries', route => route.fulfill({ json: { entries: cards } }));
  await page.route('**/api/compass/sync', route => {
    const body = route.request().postDataJSON() as { entries?: Array<Record<string, unknown>> };
    saved.push(...body.entries ?? []);
    for (const entry of body.entries ?? []) Object.assign(cards.find(found => found.id === entry.id) ?? {}, entry);
    return route.fulfill({ json: { syncedIds: (body.entries ?? []).map(entry => entry.id), noteIds: [], sessionIds: [] } });
  });
  await page.route('**/api/curate/receipt-proposals*', route => route.fulfill({ json: { pending: [
    { id: 'r1', account_id: 'acct-bali', compass_entry_id: 'came', tea_name: 'Moonlight', vendor_name: 'Hazel Wen', status: 'pending', quantity: 500, unit: 'g', purpose: 'working', created_at: '2026-12-20T00:00:00Z', updated_at: '2026-12-20T00:00:00Z' },
  ] } }));
  await page.goto('/admin/stock?view=needs');
  // The first visit to a cold server builds the page.
  await expect(button(page, 'Moonlight arrived')).toBeVisible({ timeout: 20_000 });
  return saved;
}

test('each tea waits under what it needs, with its own button', async ({ page }) => {
  await openNeeds(page);
  for (const name of ['Moonlight arrived', 'Taste Peony', 'Reject Silver Tips', 'Want Silver Tips']) await expect(button(page, name)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('an answer stays in its place with Undo', async ({ page }) => {
  const saved = await openNeeds(page);
  await button(page, 'Want Silver Tips').click();
  await expect(page.getByText('Wanted', { exact: true }).filter({ visible: true })).toBeVisible();
  await expect.poll(() => saved.some(entry => entry.id === 'tasted' && entry.decision === 'selected')).toBe(true);
  await button(page, 'Undo for Silver Tips').click();
  await expect(button(page, 'Want Silver Tips')).toBeVisible();
});

test('the arrival and the tasting open over the list, and Back closes each', async ({ page }) => {
  await openNeeds(page);
  await button(page, 'Moonlight arrived').click();
  await expect(page.getByTestId('arrival-review')).toBeVisible();
  await page.goBack();
  await expect(page.getByTestId('arrival-review')).toHaveCount(0);
  await button(page, 'Taste Peony').click();
  await expect(page).toHaveURL(/taste=leaf/);
  await page.goBack();
  await expect(page).not.toHaveURL(/taste=/);
  await expect(button(page, 'Taste Peony')).toBeVisible();
});

test('a tea with no cost is one word away, and Back returns', async ({ page, isMobile }) => {
  await openNeeds(page);
  await expect(button(page, 'Taste Peony')).toBeVisible();
  if (isMobile) await page.getByLabel('Show teas').selectOption('stock-no-cost');
  else await page.locator('.stock-show-words').getByRole('button', { name: 'No cost' }).click();
  await expect(page).toHaveURL(/view=no-cost/);
  await expect(page.getByTestId('stock-active-filters').filter({ visible: true })).toContainText('No cost');
  await page.goBack();
  await expect(button(page, 'Taste Peony')).toBeVisible();
});

test('what waits before the shop is one word each under the list, and Back returns', async ({ page }) => {
  await openNeeds(page);
  const waits = page.getByTestId('needs-waits').filter({ visible: true });
  await waits.getByRole('button').first().click();
  await expect(page).toHaveURL(/for=/);
  await expect(page.getByTestId('stock-active-filters').filter({ visible: true })).toContainText('Showing only');
  await expect(button(page, 'Taste Peony')).toHaveCount(0);
  await page.goBack();
  await expect(button(page, 'Taste Peony')).toBeVisible();
});

// The last group, "To do" (his picture to-do-today-and-after.png): what an
// agent found, a list not finished, a tea another shop shared, a reminder.
async function openTodo(page: Page) {
  const calls: string[] = [];
  let finds = [{ batch_id: 'b1', found_by: 'Hermes', url: null, vendor: 'Hazel Wen', contact: null, note: null, found_at: '2026-12-20', teas: [
    { id: 't1', name: 'Snow Bud', category: 'tea', type: 'White', year: 2024, price: null, note: null },
  ] }];
  let shares = ['Mountain Orchid', 'Winter Sprout'].map((name, index) => ({ id: `s${index + 1}`, tea_key: name, shared_metadata: { name, type: 'Oolong' }, source_account_name: 'North Tea Room' }));
  const list = {
    batch: { id: 'l1', title: 'Spring list', review_state: 'pending', journey_id: null, visit_id: null },
    sources: [{ id: 'source-l1', batch_id: 'l1', kind: 'paste', pasted_text: 'Spring list', r2_object_key: null, metadata: {} }], items: [],
  };
  const todos = [{ id: 'd1', text: 'Ask for more', done: 0, compass_entry_id: null, created_at: '2026-12-20T00:00:00Z' }];
  await openNeeds(page);
  await page.route('**/api/curate/suggestions', route => route.fulfill({ json: { waiting: finds } }));
  await page.route('**/api/curate/suggestions/pick', route => { calls.push('pick'); finds = []; return route.fulfill({ json: { ok: true } }); });
  await page.route('**/api/compass/incoming', route => route.fulfill({ json: { shares } }));
  await page.route('**/api/compass/shares/*/*', route => {
    const [, id, verb] = route.request().url().match(/shares\/(\w+)\/(\w+)/)!;
    calls.push(`${verb} ${id}`);
    shares = shares.filter(share => share.id !== id);
    return route.fulfill({ json: { ok: true } });
  });
  await page.route('**/api/curate/imports?state=incomplete', route => route.fulfill({ json: { imports: [list] } }));
  await page.route('**/api/curate/imports/l1', route => route.fulfill({ json: list }));
  await page.route('**/api/curate/todos*', route => route.fulfill({ json: { todos } }));
  await page.reload();
  await expect(button(page, 'Pick from Snow Bud')).toBeVisible({ timeout: 20_000 });
  return calls;
}

test('To do holds the find, the list, the shared teas and the reminder, each with its button', async ({ page }) => {
  const calls = await openTodo(page);
  for (const name of ['Pick from Snow Bud', 'Continue Spring list', 'Take Mountain Orchid', 'Not now, Winter Sprout', 'Done: Ask for more', '+ A to-do']) await expect(button(page, name)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await button(page, 'Take Mountain Orchid').click();
  await expect(button(page, 'Take Mountain Orchid')).toHaveCount(0);
  await button(page, 'Not now, Winter Sprout').click();
  await expect(button(page, 'Not now, Winter Sprout')).toHaveCount(0);
  expect(calls).toEqual(['accept s1', 'decline s2']);
});

test('a find opens to pick from, Back closes it, and a list continues over the page', async ({ page }) => {
  await openTodo(page);
  await button(page, 'Pick from Snow Bud').click();
  await expect(page.getByTestId('agent-finds-sheet')).toBeVisible();
  await page.goBack();
  await expect(page.getByTestId('agent-finds-sheet')).toHaveCount(0);
  await button(page, 'Continue Spring list').click();
  await button(page, 'Close Import').click();
  await expect(button(page, 'Continue Spring list')).toBeVisible();
});
