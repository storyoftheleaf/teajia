import { expect, test } from './fixtures';

test.use({ launchOptions: { args: ['--mute-audio'] }, serviceWorkers: 'block', reducedMotion: 'reduce' });
const slug = 'fictional-paper-cups-recipe';
const title = 'A fictional method for the workshop';
const method = 'Arrange the untouched paper cups';
const ingredients = [
  ...Array.from({ length: 24 }, (_, index) => `Fixture ingredient ${index + 1}, in the editor’s exact written order.`),
  'ARCHIVE-INGREDIENT-' + 'mW0'.repeat(37),
];
const steps = Array.from({ length: 26 }, (_, index) => `Approved step ${index + 1}. Move the fictional paper marker beside the open notebook.`);
const pairing = 'the synthetic notebook under the north window';
const following = 'The next section starts on the far side of the paper shelf.';

for (const layout of ['default', 'immersive_scroll']) {
  test(`${layout} keeps all approved recipe ingredients, steps, and pairing readable`, async ({ page, baseURL }, info) => {
    if (info.project.use.hasTouch) await page.setViewportSize({ width: 320, height: 730 });
    const origin = new URL(baseURL!).origin;
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.route('**/api/**', route => route.fulfill({ json: new URL(route.request().url()).pathname === '/api/articles/' + slug ? {
      id: slug, slug, title, layout_template: layout, status: 'published', tags: [],
      blocks: [
        { type: 'cover', title },
        { type: 'recipe', title: method, ingredients, steps, pairing },
        { type: 'paragraph', text: following },
      ],
    } : [] }));
    await page.goto('/article/' + slug);
    await expect(page).toHaveTitle(title + ' · Teajia', { timeout: 15000 });
    expect.soft(await page.getByText(/^Fixture ingredient \d+\b/).allTextContents()).toEqual(ingredients.slice(0, -1));
    expect.soft(await page.getByText(/^Approved step \d+\./).allTextContents()).toEqual(steps);
    const archiveIngredient = page.getByText(ingredients.at(-1)!, { exact: true });
    await expect.soft(archiveIngredient).toHaveCount(1);
    if (await archiveIngredient.count()) {
      expect(await archiveIngredient.evaluate(node => {
        const area = node.closest('.article-page-sizer')?.getBoundingClientRect();
        const content = document.createRange();
        content.selectNodeContents(node);
        return Array.from(content.getClientRects()).every(line =>
          line.left >= (area?.left ?? 0) - 1 && line.right <= (area?.right ?? innerWidth) + 1);
      })).toBe(true);
    }
    const finishing = page.getByText(steps.at(-1)!, { exact: true });
    const finishWordsInside = await finishing.evaluate(node => {
      const area = node.closest('.article-page-sizer')?.getBoundingClientRect();
      if (!area) return true;
      const words = document.createRange();
      words.selectNodeContents(node);
      return Array.from(words.getClientRects()).every(line => line.top >= area.top - 1 && line.bottom <= area.bottom + 1);
    });
    expect.soft(finishWordsInside).toBe(true);

    if (layout === 'default') {
      await finishing.evaluate(node => node.closest('section')!.scrollIntoView({ block: 'nearest', inline: 'start', behavior: 'instant' }));
    } else {
      await finishing.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
    }
    await expect(finishing).toBeInViewport({ ratio: 0.85 });
    await expect(page.getByText('Pairs with ' + pairing, { exact: false })).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      await page.evaluate(() => document.documentElement.clientWidth),
    );
    await page.screenshot({ path: info.outputPath('last-recipe-step.png') });
    if (layout === 'default') {
      const pageNumber = await finishing.evaluate(node => node.closest('section')!.getAttribute('aria-label')!.match(/^Page (\d+)/)![1]);
      await expect(page.getByRole('slider', { name: 'Reading progress' })).toHaveAttribute('aria-valuenow', pageNumber);
      await expect(finishing.locator('..')).toHaveAttribute('value', String(steps.length));
      await page.reload();
      await expect(finishing).toBeInViewport({ ratio: 0.85 });
      await page.evaluate(slug => {
        const entry = { ...window.history.state };
        delete entry.magazinePage;
        window.history.replaceState(entry, '');
        localStorage.setItem('teajia_article_' + slug, 'credits:2');
      }, slug);
      await page.reload();
      await expect(page.getByText(following, { exact: true })).toBeInViewport({ ratio: 0.85 });
    }
  });
}

test('the Carousel fits every step of an older saved checklist', async ({ page, baseURL }, info) => {
  if (info.project.use.hasTouch) await page.setViewportSize({ width: 320, height: 730 });
  const origin = new URL(baseURL!).origin;
  const checklistTitle = 'A fictional shelf checklist';
  const items = Array.from({ length: 30 }, (_, index) =>
    `Checklist item ${index + 1}. Mark each fictional shelf in the approved order before putting the notebook away.`);
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.route('**/api/**', route => route.fulfill({ json: new URL(route.request().url()).pathname === '/api/articles/' + slug ? {
    id: slug, slug, title: checklistTitle, layout_template: 'default', status: 'published', tags: [],
    blocks: [{ type: 'cover', title: checklistTitle }, { type: 'list', variant: 'checklist', items }],
  } : [] }));
  await page.goto('/article/' + slug);
  await expect(page).toHaveTitle(checklistTitle + ' · Teajia', { timeout: 15000 });
  expect(await page.getByText(/^Checklist item \d+\./).allTextContents()).toEqual(items);
  const last = page.getByText(items.at(-1)!, { exact: true });
  await last.evaluate(node => node.closest('section')!.scrollIntoView({ block: 'nearest', inline: 'start', behavior: 'instant' }));
  await expect(last).toBeInViewport({ ratio: 0.85 });
});

for (const layout of ['default', 'immersive_scroll']) {
  test(`${layout} keeps the exact written tasting notes readable`, async ({ page, baseURL }, info) => {
    if (info.project.use.hasTouch) await page.setViewportSize({ width: 320, height: 730 });
    const origin = new URL(baseURL!).origin;
    const tastingTitle = 'Synthetic notes from the labelled cups';
    const items = Array.from({ length: 18 }, (_, index) => ({
      label: `Fictional cup ${index + 1}`,
      note: `Approved note ${index + 1}. The invented sample left a faint trace of toasted paper in this fictional observation.`,
    }));
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.route('**/api/**', route => route.fulfill({ json: new URL(route.request().url()).pathname === '/api/articles/' + slug ? {
      id: slug, slug, title: tastingTitle, layout_template: layout, status: 'published', tags: [],
      blocks: [{ type: 'cover', title: tastingTitle }, { type: 'tasting_notes', items }],
    } : [] }));
    await page.goto('/article/' + slug);
    await expect(page).toHaveTitle(tastingTitle + ' · Teajia', { timeout: 15000 });
    await expect(page.locator('dl dd').filter({ hasText: /^Approved note/ })).toHaveCount(items.length);
    expect(await page.locator('dl dt').filter({ hasText: /^Fictional cup/ }).allTextContents()).toEqual(items.map(item => item.label));
    expect(await page.locator('dl dd').filter({ hasText: /^Approved note/ }).allTextContents()).toEqual(items.map(item => item.note));
    const last = page.getByText(items.at(-1)!.note, { exact: true });
    if (layout === 'default') {
      await last.evaluate(node => node.closest('section')!.scrollIntoView({ block: 'nearest', inline: 'start', behavior: 'instant' }));
    } else {
      await last.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
    }
    await expect(last).toBeInViewport({ ratio: 0.85 });
    await page.screenshot({ path: info.outputPath('written-tasting-notes.png') });
  });
}

test('the Carousel preserves explicit line breaks without clipping structured text', async ({ page, baseURL }, info) => {
  if (info.project.use.hasTouch) await page.setViewportSize({ width: 320, height: 730 });
  const origin = new URL(baseURL!).origin;
  const multiline = Array.from({ length: 35 }, (_, index) => `Line ${index + 1}`).join('\n');
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.route('**/api/**', route => route.fulfill({ json: new URL(route.request().url()).pathname === '/api/articles/' + slug ? {
    id: slug, slug, title, layout_template: 'default', status: 'published', tags: [],
    blocks: [
      { type: 'recipe', title: method, ingredients: [multiline], steps: [multiline] },
      { type: 'list', variant: 'checklist', items: [multiline] },
      { type: 'tasting_notes', items: [{ label: 'A fictional observation', note: multiline }] },
    ],
  } : [] }));
  await page.goto('/article/' + slug);
  await expect(page).toHaveTitle(title + ' · Teajia', { timeout: 15000 });

  const parts = [
    'ul[aria-label="Ingredients"] li', 'ol[aria-label="Steps"] li span:last-child',
    'ul[aria-label="Checklist"] li span:last-child', 'dl[aria-label="Tasting notes"] dd',
  ];
  for (const selector of parts) {
    const pieces = page.locator(selector);
    expect.soft((await pieces.allTextContents()).join(''), selector).toBe(multiline);
    expect.soft(await pieces.count(), selector).toBeGreaterThan(1);
    const fits = await pieces.evaluateAll(nodes => nodes.every(node => {
      const area = node.closest('.article-page-sizer')!.getBoundingClientRect();
      const words = document.createRange();
      words.selectNodeContents(node);
      return Array.from(words.getClientRects()).every(line => line.top >= area.top - 1 && line.bottom <= area.bottom + 1);
    }));
    expect.soft(fits, selector).toBe(true);
  }
});
