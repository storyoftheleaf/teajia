import { test, expect } from './fixtures';
import { installCompassHarness, openCompass } from './helpers/compassHarness';

for (const width of [320, 390]) {
  test(`a loose-tea draft keeps fractional grams through Capture and Orders at ${width}px`, async ({ page, context, baseURL }) => {
    await context.route('**/*', route => new URL(route.request().url()).origin === new URL(baseURL!).origin
      ? route.continue() : route.abort());
    await page.setViewportSize({ width, height: 844 });
    await installCompassHarness(page);
    await openCompass(page);
    await page.getByPlaceholder('Tea name').filter({ visible: true }).fill('Fractional supplier quantity');
    await page.getByLabel('Price', { exact: true }).filter({ visible: true }).fill('80');
    await page.getByRole('spinbutton', { name: 'Grams', exact: true }).filter({ visible: true }).fill('100');
    await page.getByRole('button', { name: 'Draft supplier order', exact: true }).filter({ visible: true }).first().click();
    await page.getByLabel('Purchase quantity').filter({ visible: true }).fill('250.125');
    await expect(page.getByTestId('supplier-order-total').filter({ visible: true })).toHaveText('= 200.10 Yuan');
    await page.getByRole('button', { name: 'Add to order draft', exact: true }).click();
    await page.getByRole('button', { name: 'Review supplier order', exact: true }).click();
    const order = page.getByRole('group', { name: 'Order details for Fractional supplier quantity' });
    const quantity = order.getByRole('spinbutton', { name: 'Quantity for Fractional supplier quantity' });
    await expect(quantity).toHaveValue('250.125');
    await expect(order).toContainText('200.10');
    await quantity.fill('125');
    await quantity.press('End');
    await quantity.pressSequentially('.375');
    await expect(quantity).toHaveValue('125.375');
    await expect(order).toContainText('100.30');
    await page.evaluate(() => document.fonts.ready);
    for (const target of [quantity, order]) {
      expect(await target.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

test('a pressed-tea supplier draft requires a whole piece count', async ({ page, context, baseURL }) => {
  await context.route('**/*', route => new URL(route.request().url()).origin === new URL(baseURL!).origin
    ? route.continue() : route.abort());
  await installCompassHarness(page);
  await openCompass(page);
  await page.getByPlaceholder('Tea name').filter({ visible: true }).fill('Whole pressed tea');
  await page.getByRole('button', { name: 'Tea form', exact: true }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Cake', exact: true }).filter({ visible: true }).click();
  await page.getByLabel('Price', { exact: true }).filter({ visible: true }).fill('80');
  await page.getByRole('button', { name: 'Draft supplier order', exact: true }).filter({ visible: true }).first().click();
  const quantity = page.getByLabel('Purchase quantity').filter({ visible: true });
  const add = page.getByRole('button', { name: 'Add to order draft', exact: true });
  await quantity.fill('1.5');
  await expect(quantity).toHaveValue('1.5');
  await expect(add).toBeDisabled();
  await quantity.fill('2');
  await expect(add).toBeEnabled();
  await expect(page.getByTestId('supplier-order-total').filter({ visible: true })).toHaveText('= 160.00 Yuan');
  await add.click();
  await page.getByRole('button', { name: 'Review supplier order', exact: true }).click();
  await expect(page.getByRole('spinbutton', { name: 'Quantity for Whole pressed tea' })).toHaveValue('2');
});
