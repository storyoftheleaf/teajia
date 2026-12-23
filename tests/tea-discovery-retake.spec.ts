import { test, expect } from './fixtures';

test.use({ viewport: { width: 320, height: 640 }, contextOptions: { reducedMotion: 'reduce' }, serviceWorkers: 'block' });

test.beforeEach(async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname.startsWith('/api/media/') || url.pathname === '/api/public/read/publish-state' || url.pathname === '/api/read/session') return route.fallback();
    if (url.pathname.startsWith('/api/')) return route.fulfill({ json: [] });
    return route.continue();
  });
});

test('Lessons discovery shows each question from the top and keeps the existing result until a retake is finished', async ({ page }) => {
  const button = (name: RegExp) => page.getByRole('button', { name }).first();
  const retake = button(/Start over/);
  const back = button(/^Back$/);
  await page.goto('/read/lessons');
  await page.locator('a[href="/discover"]').first().click();
  await button(/^Begin$/).click();
  // An impatient tap must never advance more than one question.
  await button(/mostly drink tea bags/).evaluate(el => {
    if (!(el instanceof HTMLButtonElement)) throw new Error('Answer is not a button');
    el.click();
    el.click();
    el.click();
  });
  const lastBrew = button(/clay teapot/);
  await lastBrew.scrollIntoViewIfNeeded();
  await lastBrew.click();
  const flavors = page.getByRole('heading', { name: /What flavors/ });
  await expect(flavors).toBeFocused();
  await expect(flavors).toBeInViewport({ ratio: 1 });
  await button(/Light, floral/).click();
  await button(/Quiet & solo/).click();
  await button(/Energy & focus/).click();
  await button(/See my profile/).click();
  const summary = page.locator('#main-content dl').first();
  await expect(summary).toContainText('I mostly drink tea bags');
  const original = await summary.textContent();

  await retake.click();
  await expect(button(/mostly drink tea bags/)).toHaveAttribute('aria-pressed', 'false');
  await button(/brew loose-leaf/).click();
  await expect(button(/clay teapot/)).toBeVisible();
  await back.click();
  await expect(button(/brew loose-leaf/)).toBeVisible();
  await back.click();
  await expect(summary).toHaveText(original!);
  await retake.click();
  await expect(button(/mostly drink tea bags/)).toBeVisible();
  await page.reload();
  await expect(summary).toHaveText(original!);

  await retake.click();
  await button(/brew loose-leaf/).click();
  await button(/A teapot \(any/).click();
  await button(/Sweet, roasted/).click();
  await button(/One-on-one/).click();
  await button(/Flavor & craft/).click();
  await button(/See my profile/).click();
  await expect(summary).toContainText('I brew loose-leaf at home');
  await page.reload();
  await expect(summary).toContainText('I brew loose-leaf at home');
  await expect(summary).not.toContainText('I mostly drink tea bags');
});

test('the result’s secondary retake actions start the questionnaire without discarding the stored answers', async ({ page }) => {
  await page.goto('/discover');
  for (const [count, label] of [[3, 'Refresh your profile'], [8, 'Retake instead']] as const) {
    await page.evaluate(size => localStorage.setItem('teajia-storage', JSON.stringify({ version: 0, state: {
      teaDiscoveryProfile: {
        answers: { experience: 'bags', brew: 'yixing', flavor: 'light', temperament: 'solo', motivation: ['energy'] },
        completedAt: new Date().toISOString(), level: 'curious', threadIds: [],
      },
      tastingJournal: Array.from({ length: size }, (_, i) => ({ id: 'fixture-tea-' + i, productType: 'Oolong' })),
    } })), count);
    await page.reload();
    await page.getByRole('button', { name: label }).click();
    await expect(page.getByRole('heading', { name: /Where are you with tea/ })).toBeVisible();
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(page.locator('#main-content dl').first()).toContainText('I mostly drink tea bags');
  }
});
