import { expect, test, type Page } from './fixtures';

async function openAdvise(page: Page) {
  await page.goto('/advise', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: /Open a\s*tea space/ })).toBeVisible();
}

test('shows the five steps and links the other ways inside Your tea space', async ({ page }) => {
  await openAdvise(page);
  await expect(page.getByRole('heading', { name: 'How a space comes together' })).toBeVisible();
  await expect(page.getByText('We bring what it needs to reach its goal.')).toBeVisible();
  await expect(page.getByRole('link', { name: /Tea for your business/i }).first()).toHaveAttribute('href', '/for-your-space');
  await expect(page.getByRole('link', { name: /Open a tea shop/i }).first()).toHaveAttribute('href', '/store-launch-playbook');
  await expect(page.getByRole('link', { name: /Visit a tea space/i })).toHaveAttribute('href', '/tea-houses/visit');
});

test('stays within mobile width and leaves the locked bottom bar unchanged', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openAdvise(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(2);

  const bottomBar = page.getByTestId('bottom-tab-bar');
  await expect(bottomBar).toBeVisible();
  await expect(bottomBar.getByRole('button', { name: 'Read' })).toBeVisible();
  await expect(bottomBar.getByRole('button', { name: 'Craft' })).toHaveCount(0);
  // Advise sits under Offerings (2026-12-07; under Tea spaces before that).
  await expect(bottomBar.getByRole('button', { name: 'Advise' })).toHaveCount(0);
  await expect(bottomBar.getByRole('button', { name: 'Offerings' })).toHaveAttribute('aria-current', 'page');
  await expect(bottomBar.getByRole('button', { name: 'Shop' })).toBeVisible();
});

test('the lead cover opens the inquiry form', async ({ page }) => {
  await openAdvise(page);
  await page.getByRole('button', { name: 'Start a conversation', exact: true }).click();
  await expect(page.getByLabel('Your name')).toBeVisible();
  await expect(page.getByText('What is the space for?')).toBeVisible();
});

test('on a desk each step band halves, the picture and the words swapping sides', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openAdvise(page);
  const sides = await page.locator('.tsb-run > .tsb-split').evaluateAll(bands => bands.slice(0, 5).map(band => {
    const words = band.querySelector('.tsb-words')!.getBoundingClientRect();
    const media = band.querySelector('.tsb-media')!.getBoundingClientRect();
    return media.left < words.left ? 'picture-left' : 'picture-right';
  }));
  expect(sides).toEqual(['picture-left', 'picture-right', 'picture-left', 'picture-right', 'picture-left']);
});
