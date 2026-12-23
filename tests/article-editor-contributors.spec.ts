import { expect, test, type Page } from './fixtures';

const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
const token = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: 'owner', role: 'owner', active_account_id: 'acct', memberships: [{ account_id: 'acct', role: 'owner' }], exp: Math.floor(Date.now() / 1000) + 3600 })}.sig`;
const article = { id: 'legacy', review_digest: 'a'.repeat(64), account_id: 'acct', title: 'Legacy Article', slug: 'legacy', status: 'draft', author_id: 'legacy-writer', subject_ids: [], pull_quote: '', pull_quote_subject: '', tags: [], blocks: [], created_at: '2026-01-01', updated_at: '2026-01-01' };

test('article editor selects account contributors while preserving the current legacy author', async ({ page }) => {
  let update: any = null;
  await page.addInitScript(jwt => localStorage.setItem('teajia_token', jwt), token);
  await page.route('**/api/**', async route => {
    const request = route.request(); const path = new URL(request.url()).pathname;
    if (path === '/api/admin/articles' && request.method() === 'GET') return route.fulfill({ json: [article] });
    if (path === '/api/admin/articles/legacy' && request.method() === 'GET') return route.fulfill({ json: article });
    if (path === '/api/admin/articles/legacy' && request.method() === 'PUT') { update = JSON.parse(request.postData() || '{}'); return route.fulfill({ json: { ...article, ...update } }); }
    if (path === '/api/admin/contributor-options') return route.fulfill({ json: { contributors: [
      { id: 'writer-one', slug: 'writer-one', display_name: 'Writer One', status: 'published' },
      { id: 'subject-one', slug: 'subject-one', display_name: 'Subject One', status: 'published' },
    ] } });
    return route.fulfill({ json: {} });
  });
  await page.goto('/admin/magazine');
  await page.getByRole('button', { name: /Legacy Article/ }).click();
  const mobileMetadata = page.getByText('Article metadata', { exact: true });
  if (await page.evaluate(() => matchMedia('(max-width: 1023px)').matches)) await mobileMetadata.click();
  const author = page.locator('select[aria-label="Author"]:visible');
  await expect(author).toHaveValue('legacy-writer');
  await expect(author.locator('option:checked')).toHaveText('Legacy author: legacy-writer');
  await author.selectOption('writer-one');
  await page.locator('select[aria-label="Pull quote subject"]:visible').selectOption('subject-one');
  await page.getByLabel('Pull quote', { exact: true }).filter({ visible: true }).fill('A synthetic pull quote.');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(() => update).toMatchObject({ author_id: 'writer-one', pull_quote_subject: 'subject-one', pull_quote: 'A synthetic pull quote.' });
  expect(JSON.stringify(update)).not.toContain('Barry');
});


test('published native edits offer an explicit reviewed replacement after private save', async ({ page }) => {
  const live = { ...article, title: 'Native public A', status: 'published', author_id: null };
  let current: any = live;
  const publications: any[] = [];
  await page.addInitScript(jwt => localStorage.setItem('teajia_token', jwt), token);
  await page.route('**/api/**', async route => {
    const request = route.request(); const path = new URL(request.url()).pathname;
    if (path === '/api/admin/articles') return route.fulfill({ json: [live] });
    if (path === '/api/admin/articles/legacy' && request.method() === 'GET') return route.fulfill({ json: current });
    if (path === '/api/admin/articles/legacy' && request.method() === 'PUT') {
      current = { ...current, ...request.postDataJSON(), review_digest: 'b'.repeat(64), has_pending_revision: true };
      return route.fulfill({ json: current });
    }
    if (path === '/api/admin/articles/legacy/publish') {
      publications.push(request.postDataJSON());
      current = { ...current, review_digest: 'c'.repeat(64), has_pending_revision: false };
      return route.fulfill({ json: current });
    }
    if (path === '/api/admin/contributor-options') return route.fulfill({ json: { contributors: [] } });
    return route.fulfill({ json: {} });
  });
  await page.goto('/admin/magazine');
  await page.getByRole('button', { name: /Native public A/ }).click();
  await page.locator('input:visible').first().fill('Native private B');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Publish changes', exact: true })).toBeVisible();
  expect(publications).toEqual([]);
  await page.getByRole('button', { name: 'Publish changes', exact: true }).click();
  await expect.poll(() => publications).toEqual([{ review_digest: 'b'.repeat(64) }]);
  await expect(page.getByRole('button', { name: 'Unpublish', exact: true })).toBeVisible();
});

async function openMagazineWithEditorialFixture(page: Page, baseURL: string, storedDraft?: 'links' | 'text') {
  const candidate = { ...article, title: 'Synthetic candidate B', blocks: [{ type: 'paragraph', text: 'Synthetic candidate text.' }] };
  const published = { ...article, title: 'Synthetic public A', status: 'published', blocks: [{ type: 'paragraph', text: 'Synthetic published text.' }], editorial_pilot: {
    review_digest: 'b'.repeat(64), placement_review_digest: 'c'.repeat(64), candidate_id: 'candidate-b', content_hash: 'd'.repeat(64), source_revision: 2, placed: false,
    approved_id: 'candidate-a', approved_source_revision: 1, ready: true, candidate,
  } };
  const current = storedDraft ? {
    ...published,
    status: 'draft',
    title: 'Synthetic stored draft',
    blocks: storedDraft === 'text' ? [{ type: 'paragraph', text: 'Synthetic body text. '.repeat(240) }] : [
      { type: 'product_link', href: '/shop/synthetic-review-tea-a', title: 'Synthetic first attached tea' },
      { type: 'product_link', href: '/shop/synthetic-review-tea-b', title: 'Synthetic last attached tea' },
    ],
    editorial_pilot: { ...published.editorial_pilot, approved_id: null, approved_source_revision: null },
  } : published;
  const origin = new URL(baseURL).origin;
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(new URL(origin).hostname)) throw new Error('Magazine review uses a local fixture.');
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.addInitScript(jwt => localStorage.setItem('teajia_token', jwt), token);
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/admin/articles') return route.fulfill({ json: [current] });
    if (path === '/api/admin/articles/legacy') return route.fulfill({ json: current });
    return route.fulfill({ json: {} });
  });
  await page.goto('/admin/magazine');
  return page.getByRole('button', { name: current.title });
}

test('editorial candidate review requires selecting the candidate before replacement', async ({ page, baseURL }, testInfo) => {
  const opener = await openMagazineWithEditorialFixture(page, baseURL!);
  await opener.click();
  const replace = page.getByRole('button', { name: 'Replace public edition', exact: true });
  await expect(replace).toBeDisabled();
  await page.getByRole('button', { name: /WordForge revision 2/ }).click();
  await expect(replace).toBeEnabled();
  await expect(page.frameLocator('iframe[title="Immersive reader preview"]').getByTestId('immersive-preview-article').locator('.immersive-reveal').first()).toHaveCSS('filter', 'none');
  await page.screenshot({ path: testInfo.outputPath('magazine-editorial-shared-buttons.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(replace).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('magazine-editorial-shared-buttons-mobile.png') });
});


test('WordForge review keeps the keyboard in the open edition and returns focus on Escape', async ({ page, baseURL }) => {
  const opener = await openMagazineWithEditorialFixture(page, baseURL!);
  await opener.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'WordForge editions' });
  const close = dialog.getByRole('button', { name: 'Close', exact: true });
  await expect(dialog).toBeVisible();
  await expect.soft(close).toBeFocused({ timeout: 2000 });

  await dialog.getByRole('button', { name: /WordForge revision 2/ }).click();
  const replace = dialog.getByRole('button', { name: 'Replace public edition' });
  await replace.focus();
  await page.keyboard.press('Tab');
  await expect.soft(close).toBeFocused({ timeout: 2000 });
  await close.focus();
  await page.keyboard.press('Shift+Tab');
  await expect.soft(replace).toBeFocused({ timeout: 2000 });

  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
});


test('stored WordForge draft tabs through the preview links in both directions', async ({ page, baseURL, browserName }) => {
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
  const opener = await openMagazineWithEditorialFixture(page, baseURL!, 'links');
  await opener.click();
  const dialog = page.getByRole('dialog', { name: 'WordForge editions' });
  await expect(dialog.getByRole('button', { name: 'Publish reviewed edition' })).toBeDisabled();
  const close = dialog.getByRole('button', { name: 'Close', exact: true });
  const desktop = dialog.getByRole('button', { name: 'Desktop', exact: true });
  const preview = page.frameLocator('iframe[title="Immersive reader preview"]');
  const firstTea = preview.getByRole('link', { name: /Synthetic first attached tea/ });
  const lastTea = preview.getByRole('link', { name: /Synthetic last attached tea/ });
  await expect(lastTea).toBeVisible();
  await desktop.focus();
  await page.keyboard.press(tab);
  await expect(firstTea).toBeFocused({ timeout: 2000 });
  await page.keyboard.press(tab);
  await expect(lastTea).toBeFocused({ timeout: 2000 });
  await page.keyboard.press(tab);
  await expect(close).toBeFocused({ timeout: 2000 });
  await page.keyboard.press('Shift+' + tab);
  await expect(lastTea).toBeFocused({ timeout: 2000 });
  await page.keyboard.press('Shift+' + tab);
  await expect(firstTea).toBeFocused({ timeout: 2000 });
  await page.keyboard.press('Shift+' + tab);
  await expect(desktop).toBeFocused({ timeout: 2000 });
  await page.keyboard.press(tab);
  if (browserName === 'webkit') {
    // The same-origin srcdoc is sandboxed without scripts. This runner keeps
    // keyboard scrolling and native focus traversal, but does not relay Escape.
    await page.keyboard.press(tab);
    await page.keyboard.press(tab);
    await expect(close).toBeFocused();
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
});


test('a stored WordForge text-only preview keeps its keyboard scroll inside the dialog', async ({ page, baseURL, browserName }) => {
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
  const opener = await openMagazineWithEditorialFixture(page, baseURL!, 'text');
  await opener.click();
  const dialog = page.getByRole('dialog', { name: 'WordForge editions' });
  const close = dialog.getByRole('button', { name: 'Close', exact: true });
  const frame = dialog.locator('iframe');
  const preview = frame.contentFrame().getByTestId('immersive-preview-article');
  await expect(preview).toBeVisible();
  await dialog.getByRole('button', { name: 'Desktop', exact: true }).focus();
  await page.keyboard.press(tab);
  await expect(frame).toBeFocused({ timeout: 2000 });
  await page.keyboard.press('PageDown');
  await expect.poll(() => preview.evaluate(el => el.ownerDocument.defaultView!.scrollY)).toBeGreaterThan(0);
  await page.keyboard.press(tab);
  await expect(close).toBeFocused({ timeout: 2000 });
});
