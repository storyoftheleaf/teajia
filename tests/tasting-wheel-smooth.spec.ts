import { test, expect } from './fixtures';
import { installCompassHarness, openCompass } from './helpers/compassHarness';

// The wheel must stay light on slow phones: a tap redraws once, and the wheel goes
// quiet as soon as it settles instead of rewriting every slice for seconds.
test('a taste tap redraws once and the wheel settles quietly', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await installCompassHarness(page);
  await openCompass(page);
  await page.getByPlaceholder('Tea name').filter({ visible: true }).fill('Smooth wheel');
  await page.getByTestId('curate-taste-button').filter({ visible: true }).click();
  await page.getByLabel(/tasting sections/i).getByRole('button', { name: 'Taste', exact: true }).filter({ visible: true }).click();
  // Wheel slices are clipped buttons; keyboard presses reach them like the five tastes test.
  await page.getByRole('button', { name: /^Explore Fresh fruit/ }).focus();
  await page.keyboard.press('Enter');
  const taste = page.getByRole('button', { name: 'Peach · Taste', exact: true });
  await expect(taste).toHaveAttribute('aria-pressed', 'false');
  await page.waitForTimeout(2500);

  await page.evaluate(() => {
    const counts = { tap: 0, settled: 0, phase: 'tap' as 'tap' | 'settled' };
    (window as unknown as { wheelWrites: typeof counts }).wheelWrites = counts;
    new MutationObserver(records => { counts[counts.phase] += records.length; })
      .observe(document.querySelector('.tea-wheel')!, { subtree: true, attributes: true, childList: true });
  });
  await taste.focus();
  await page.keyboard.press('Enter');
  await expect(taste).toHaveAttribute('aria-pressed', 'true');
  await page.waitForTimeout(1200);
  await page.evaluate(() => { (window as unknown as { wheelWrites: { phase: string } }).wheelWrites.phase = 'settled'; });
  await page.waitForTimeout(800);
  const writes = await page.evaluate(() => (window as unknown as { wheelWrites: { tap: number; settled: number } }).wheelWrites);
  expect(writes.tap).toBeLessThan(400);
  expect(writes.settled).toBe(0);
});
