import { test, expect } from './fixtures';
import { installCompassHarness } from './helpers/compassHarness';

const cases = [
  { name: 'receives the balance on the saved line even without a product ID', lineId: 'receipt-silver-needle' },
  { name: 'hides other receipts when the saved line mismatches', lineId: 'missing-line', productId: 'stock-silver-needle' },
];

for (const scenario of cases) {
  test(`Curate Buying ${scenario.name}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const recordedAt = '2026-11-12T00:00:00Z';
    const item = { id: 'silver-needle', addedAt: recordedAt, name: 'Silver Needle', type: 'White', form: 'Loose', year: 2024,
      quantityGrams: 250, pricePerUnit: 0.36, priceIsPerGram: true, currency: 'Yuan', compassEntryId: 'silver-needle', purchaseReceiptLineId: scenario.lineId, productId: scenario.productId };
    const receiptLine = {
      id: 'receipt-silver-needle', product_id: 'stock-silver-needle', product_name: 'Silver Needle',
      expected_quantity: 250, received_quantity: 100, cancelled_quantity: 0, unit: 'g', intended_purpose: 'working',
    };
    const otherLine = {
      ...receiptLine, id: 'other-silver-needle-line', expected_quantity: 100, received_quantity: 40, cancelled_quantity: 10,
    };
    const otherItem = {
      ...item, id: 'other-silver-needle', quantityGrams: 100, purchaseReceiptLineId: otherLine.id,
    };
    await installCompassHarness(page, {
      compassEntries: [{ id: 'silver-needle', name: 'Silver Needle', category: 'tea', type: 'White', form: 'Loose', year: 2024,
        vendor_name: 'Cloud Mountain Tea', vendor_id: 'vendor-demo', status: 'noted', price_amount: 90, price_currency: 'Yuan', price_per_unit_grams: 250,
        notes: '', photos: '[]', audio_clips: '[]', created_at: recordedAt, updated_at: recordedAt }],
      customers: [{ id: 'vendor-demo', name: 'Cloud Mountain Tea', tags: ['vendor'] }],
      inventoryReceipts: [
        { id: 'receipt-demo', source_ref: 'po-demo', state: 'partially_received', lines: [receiptLine] },
        { id: 'other-receipt', source_ref: 'other-po', state: 'partially_received', lines: [otherLine] },
      ],
      purchaseOrders: [{ id: 'po-demo', receipt_id: 'receipt-demo', vendor_name: 'Cloud Mountain Tea', vendor_id: 'vendor-demo', display_currency: 'Yuan', items_json: JSON.stringify([item]), status: 'confirmed' }],
      rates: [{ currency: 'Yuan', rate_to_usd: 7.1 }],
    });
    const receiveRequests: unknown[] = [];
    await page.route('**/api/inventory/receipt-lines/receipt-silver-needle/receive', async route => {
      receiveRequests.push(route.request().postDataJSON());
      await route.fulfill({ json: { received_quantity: 250, remaining_quantity: 0 } });
    });
    await page.goto('/admin/curate-parts?tab=buying', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('No orders yet. Tap Order on a tea.', { exact: true }).filter({ visible: true })).toBeVisible({ timeout: 20_000 });
    await page.evaluate(async ({ item, otherItem, recordedAt }) => {
      // @ts-expect-error Vite fixture import.
      const { useLedgerStore } = await import('/src/lib/ledgerStore.ts');
      const order = {
        id: 'order-demo', direction: 'purchase' as const, counterpartyName: 'Cloud Mountain Tea',
        purchaseOrderId: 'po-demo', purchaseOrderReceiptId: 'receipt-demo', currency: 'Yuan' as const,
        status: 'confirmed' as const, items: [item], photos: [], createdAt: recordedAt, updatedAt: recordedAt,
      };
      useLedgerStore.setState({
        transactions: [order, {
          ...order, id: 'other-order', purchaseOrderId: 'other-po', purchaseOrderReceiptId: 'other-receipt', items: [otherItem],
        }],
      });
    }, { item, otherItem, recordedAt });
    const card = page.getByTestId('curate-order-line-silver-needle').filter({ visible: true });
    await expect(card).toBeVisible();
    const details = card.getByRole('group', { name: 'Order details for Silver Needle' });
    const receive = card.getByRole('button', { name: 'Receive 150g' });
    if (scenario.productId) {
      const otherCard = page.getByTestId('curate-order-line-other-silver-needle').filter({ visible: true });
      await expect(otherCard.getByText('40 g', { exact: true })).toBeVisible();
      await expect(otherCard.getByText('50 g', { exact: true })).toBeVisible();
      await expect(card.getByText('Receipt unavailable', { exact: true })).toBeVisible();
      await expect(details.getByText('100 g', { exact: true })).toHaveCount(0);
      await expect(details.getByText('150 g', { exact: true })).toHaveCount(0);
      await expect(card).not.toContainText(/\b\d+\s*g\s+(received|due)\b/i);
      await expect(card.getByRole('button', { name: /^Receive/ })).toHaveCount(0);
      await card.screenshot({ path: test.info().outputPath('receipt-unavailable.png'), animations: 'disabled' });
    } else {
      await expect(card.getByText('Part received', { exact: true })).toBeVisible();
      await expect(details.getByText('100 g', { exact: true })).toBeVisible();
      await expect(details.getByText('150 g', { exact: true })).toBeVisible();
      await card.screenshot({ path: test.info().outputPath('curate-buying.png'), animations: 'disabled' });
      await receive.click();
      await expect.poll(() => receiveRequests).toEqual([{
        quantity: 150,
        idempotency_key: 'ledger-arrival:receipt-silver-needle:100:150',
      }]);
    }
  });
}
