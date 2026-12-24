import { expect, type Locator, type Page } from '../fixtures';

/** Place the next action behind the floating bar, as on a short screen or at high zoom. */
export async function tabAboveBar(page: Page, previous: Locator, action: Locator) {
  const bar = page.getByTestId('bottom-tab-bar');
  await expect(bar).toBeVisible();
  await expect(action).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await bar.evaluate(el => Promise.allSettled(el.getAnimations().map(animation => animation.finished)));
  await previous.focus();

  // Use the rendered action and bar so different font metrics reproduce the same overlap.
  const bottom = await action.evaluate(el => el.getBoundingClientRect().bottom);
  const gap = await bar.evaluate(el => innerHeight - el.getBoundingClientRect().bottom);
  await page.setViewportSize({ width: page.viewportSize()!.width, height: Math.ceil(bottom + gap) });
  await page.keyboard.press('Tab');
  await expect(action).toBeFocused();
  await expect.poll(async () => {
    const box = await action.boundingBox();
    const nav = await bar.boundingBox();
    return !!box && !!nav && box.y >= 0 && box.y + box.height <= nav.y;
  }, { message: 'The whole focused action should be above the bottom bar' }).toBe(true);
}
