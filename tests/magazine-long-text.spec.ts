import { expect, test } from './fixtures';

test.use({ launchOptions: { args: ['--mute-audio'] }, serviceWorkers: 'block', reducedMotion: 'reduce' });
const longWord = 'Pneumonoultramicroscopicsilicovolcanoconiosis';
const title = longWord + ' in a workbench notebook';

for (const layout of ['default', 'immersive_scroll']) {
  test(`${layout} keeps a long cover word inside the frame at narrow width`, async ({ page, baseURL }, info) => {
    if (info.project.use.hasTouch) await page.setViewportSize({ width: 320, height: 720 });
    const origin = new URL(baseURL!).origin;
    const slug = 'long-workbench-fixture';
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.route('**/api/**', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname === '/api/articles/' + slug) return route.fulfill({ json: {
        id: slug, slug, title, layout_template: layout, status: 'published', tags: [],
        blocks: [{ type: 'cover', title }, { type: 'paragraph', text: 'A modified test edition uses fictional material.' }],
      } });
      return route.fulfill({ json: [] });
    });
    await page.goto('/article/' + slug);
    const heading = page.getByRole('heading', { name: title, level: 1 });
    await expect(heading).toBeInViewport();
    await page.evaluate(() => document.fonts.ready);
    await expect.poll(() => heading.evaluate(element => {
      const range = document.createRange();
      range.selectNodeContents(element);
      const bounds = element.getBoundingClientRect();
      return Array.from(range.getClientRects(), rect => Math.max(
        bounds.left - rect.left,
        rect.right - bounds.right,
        rect.right - document.documentElement.clientWidth,
      )).reduce((maximum, overflow) => Math.max(maximum, overflow), 0);
    })).toBeLessThanOrEqual(2);
    await page.screenshot({ path: info.outputPath('long-title.png') });
  });
}

for (const layout of ['default', 'immersive_scroll']) {
  test(`${layout} makes the full length of an older stored paragraph readable`, async ({ page, baseURL }, info) => {
    await page.setViewportSize({ width: 320, height: 720 });
    const origin = new URL(baseURL!).origin;
    const slug = 'fictional-lengthy-workbench-passage';
    const title = 'The Workshop Ledger';
    const intro = 'A fictional ledger held two centuries of accounts.';
    const finalSentence = 'I signed the last line as the light disappeared.';
    const paragraph = Array.from({ length: 36 }, (_, i) =>
      `On shelf ${i + 1} we found a folded letter. It gave the name of a worker and the date of the firing.`
    ).join(' ') + ' ' + finalSentence;
    if (layout === 'default') {
      await page.addInitScript(key => {
        // This older index meant the final page before the long paragraph
        // needed continuation cards. Only seed it for the first visit.
        if (!sessionStorage.getItem(key)) {
          localStorage.setItem(key, '4');
          sessionStorage.setItem(key, 'seeded');
        }
      }, 'teajia_article_' + slug);
    }
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.route('**/api/**', route => route.fulfill({ json: new URL(route.request().url()).pathname === '/api/articles/' + slug ? {
      id: slug, slug, title, layout_template: layout, status: 'published', tags: [],
      blocks: [{ type: 'cover', title }, { type: 'intro', text: intro }, { type: 'paragraph', text: paragraph }],
    } : [] }));
    await page.goto('/article/' + slug);
    await expect(page).toHaveTitle(title + ' · Teajia');
    const progress = page.getByRole('slider', { name: 'Reading progress' });
    if (layout === 'default') {
      await expect.poll(() => progress.evaluate(slider =>
        slider.getAttribute('aria-valuenow') === slider.getAttribute('aria-valuemax'))).toBe(true);
    }
    await page.evaluate(() => document.fonts.ready);
    const tail = page.locator('p').filter({ hasText: 'disappeared.' }).first();
    await expect(tail).toHaveCount(1);
    const lastWordsFit = await tail.evaluate(element => {
      const last = 'disappeared.';
      const card = element.closest('.article-page-sizer');
      const page = card?.closest('section');
      if (page) page.scrollIntoView({ inline: 'start', block: 'nearest', behavior: 'instant' });
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      let wordNode: Node | null = walker.nextNode();
      while (wordNode && !wordNode.textContent?.includes(last)) wordNode = walker.nextNode();
      if (!wordNode) return false;
      const start = wordNode.textContent!.indexOf(last);
      const words = document.createRange();
      words.setStart(wordNode, start);
      words.setEnd(wordNode, start + last.length);
      if (!card) element.scrollIntoView({ block: 'end', behavior: 'instant' });
      const bounds = card?.getBoundingClientRect();
      const bottom = bounds ? Math.min(bounds.bottom, window.innerHeight) : window.innerHeight;
      const top = bounds ? Math.max(bounds.top, 0) : 0;
      const lines = Array.from(words.getClientRects());
      return lines.length > 0 && lines.every(line => line.top >= top - 2 && line.bottom <= bottom + 2);
    });
    expect(lastWordsFit).toBe(true);

    const text = layout === 'default'
      ? (await page.getByRole('region', { name: 'Article pages' }).locator('p').allTextContents())
        .filter(value => /On shelf|last line/.test(value)).join(' ')
      : await tail.textContent();
    expect(text?.replace(/\s+/g, ' ').trim()).toBe(paragraph);
    await page.screenshot({ path: info.outputPath('last-paragraph-words.png') });
    if (layout === 'default') {
      const target = await tail.evaluate(element => element.closest('section')!.getAttribute('aria-label')!.match(/^Page (\d+)/)![1]);
      await expect(progress).toHaveAttribute('aria-valuenow', target);
      await page.reload();
      await expect(progress).toHaveAttribute('aria-valuenow', target);
    }
  });
}

test('the Carousel shows the full stored quotation and its attribution', async ({ page, baseURL }, info) => {
  const origin = new URL(baseURL!).origin;
  const slug = 'fictional-extended-quotation';
  const heading = 'Synthetic Workshop Interview';
  const credit = 'Synthetic Attribution';
  const tail = 'copper dusk.';
  const following = 'The registry closed after that interview.';
  const passage = Array.from({ length: 19 }, (_, index) =>
    `We moved bundle ${index + 1} past the cold workbench when the room was empty.`
  ).join(' ') + ' The last one stayed until the ' + tail;
  await page.setViewportSize(info.project.use.hasTouch ? { width: 320, height: 690 } : { width: 1280, height: 900 });
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.route('**/api/**', route => route.fulfill({ json: new URL(route.request().url()).pathname === '/api/articles/' + slug ? {
    id: slug, slug, title: heading, layout_template: 'default', status: 'published', tags: [],
    blocks: [
      { type: 'cover', title: heading }, { type: 'quote', text: passage, attribution: credit },
      { type: 'paragraph', text: following },
    ],
  } : [] }));
  await page.goto('/article/' + slug);
  await expect(page).toHaveTitle(heading + ' · Teajia');
  const citation = page.getByText(credit, { exact: true });
  const quotes = page.getByRole('region', { name: 'Article pages' }).locator('blockquote');
  const last = quotes.filter({ hasText: tail });
  await expect(last).toHaveCount(1);
  expect((await quotes.allTextContents()).join('')).toBe(passage);
  await last.evaluate(el => el.closest('section')!.scrollIntoView({ block: 'nearest', inline: 'start', behavior: 'instant' }));
  await expect(citation).toBeInViewport({ ratio: 0.9 });
  const allWordsFit = await quotes.evaluateAll(elements => elements.every(quote => {
    const bounds = quote.closest('.article-page-sizer')!.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(quote);
    return Array.from(range.getClientRects()).every(line => line.bottom <= bounds.bottom + 1 && line.top >= bounds.top - 1);
  }));
  expect(allWordsFit).toBe(true);
  await page.screenshot({ path: info.outputPath('last-quotation-words-and-attribution.png') });
  for (const oldIndex of ['2', 'continued:2', 'inline:2']) {
    await page.evaluate(({ slug, oldIndex }) => {
      const entry = { ...window.history.state };
      delete entry.magazinePage;
      window.history.replaceState(entry, '');
      localStorage.setItem('teajia_article_' + slug, oldIndex);
    }, { slug, oldIndex });
    await page.reload();
    await expect(page.getByText(following, { exact: true })).toBeInViewport({ ratio: 0.9 });
  }
});

test('the Carousel keeps a long interview answer together with its question in reading order', async ({ page, baseURL }, info) => {
  const origin = new URL(baseURL!).origin;
  const slug = 'fictional-extended-interview';
  const heading = 'Synthetic Conversation at the Kiln';
  const question = 'What stayed with you after the kiln cooled?';
  const finalWords = 'the last coals went cold.';
  const answer = Array.from({ length: 34 }, (_, index) =>
    `We copied page ${index + 1} slowly and recorded where every sample had come from.`
  ).join(' ') + ' I kept writing until ' + finalWords;
  await page.setViewportSize(info.project.use.hasTouch ? { width: 320, height: 690 } : { width: 1280, height: 900 });
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.route('**/api/**', route => route.fulfill({ json: new URL(route.request().url()).pathname === '/api/articles/' + slug ? {
    id: slug, slug, title: heading, layout_template: 'default', status: 'published', tags: [],
    blocks: [{ type: 'cover', title: heading }, { type: 'qa_pair', items: [{ q: question, a: answer }] }],
  } : [] }));
  await page.goto('/article/' + slug);
  await expect(page).toHaveTitle(heading + ' · Teajia');
  await expect(page.getByText(question, { exact: true })).toHaveCount(1);
  expect((await page.locator('[data-interview-answer]').allTextContents()).join('')).toBe(answer);
  const end = page.getByText(new RegExp(finalWords));
  await expect(end).toHaveCount(1);
  await end.evaluate(el => el.closest('section')!.scrollIntoView({ block: 'nearest', inline: 'start', behavior: 'instant' }));
  const readableEnd = await end.evaluate((element, words) => {
    const text = element.firstChild!;
    const start = text.textContent!.indexOf(words);
    const range = document.createRange();
    range.setStart(text, start);
    range.setEnd(text, start + words.length);
    const clip = element.closest('.article-page-sizer')!.getBoundingClientRect();
    return Array.from(range.getClientRects()).every(line => line.bottom <= clip.bottom + 1 && line.top >= clip.top - 1);
  }, finalWords);
  expect(readableEnd).toBe(true);
  await page.screenshot({ path: info.outputPath('last-interview-answer-words.png') });
});
