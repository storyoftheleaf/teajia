import { expect, test } from './fixtures';

const api = process.env.TEAJIA_SYNTHETIC_CITATION_API;
const site = process.env.PLAYWRIGHT_BASE_URL;
test.use({ launchOptions: { args: ['--mute-audio'] }, serviceWorkers: 'block' });
test.skip(!api || !site, 'Needs the schema-only loopback Worker with a synthetic Wisdom index.');

const kiln = 'synthetic-kiln:definition';
const cup = 'synthetic-cup:definition';
const claims = [
  { claimId: kiln, pageId: 'synthetic-kiln', label: 'Fixture kiln claim', text: 'A fixture kiln used paper.' },
  { claimId: cup, pageId: 'synthetic-cup', label: 'Fixture cup claim', text: 'A fixture cup was blue.' },
].map(claim => ({ ...claim, rev: 1, reviewState: 'approved', scope: 'Synthetic workshop', terms: [] }));
const pages = claims.map(claim => ({ id: claim.pageId, kind: 'named_tea', visibility: 'public', label: claim.label }));

test('a citation waits for its new passage and stays private until the reviewed edition publishes', async ({ page, request }) => {
  expect(new URL(api!).hostname).toBe('127.0.0.1');
  const origin = new URL(site!).origin;
  expect(new URL(origin).hostname).toBe('127.0.0.1');
  const auth = await request.post(api + '/api/auth/login', { data: { identifier: 'sandbox', password: 'sandbox' } });
  expect(auth.status()).toBe(200);
  const { token } = await auth.json();
  const headers = { Authorization: 'Bearer ' + token, 'X-Teajia-Account': 'acc_teajia_bali' };
  const suffix = crypto.randomUUID().slice(0, 8);
  const slug = 'fixture-citation-ui-' + suffix;
  const title = 'Fictional Workshop Edition ' + suffix;
  const newPassage = 'The fixture blue cup stayed inside its wooden case.';
  const revisedLegacy = 'The synthetic kiln stayed dry behind a paper shutter.';
  const created = await request.post(api + '/api/admin/articles', { headers, data: {
    slug, title, blocks: [{ type: 'paragraph', text: 'The synthetic kiln stayed dry.' }],
  } });
  expect(created.status()).toBe(201);
  const first = await created.json();
  const endpoint = '/api/admin/articles/' + first.id;
  const citationPath = endpoint + '/wisdom-claim-uses';
  const seed = await request.put(api + citationPath, { headers, data: {
    review_digest: first.review_digest,
    uses: [{ block_index: 0, claim_id: kiln, rev_used: 1, use_kind: 'prose' }],
  } });
  expect(seed.status()).toBe(200);
  const publication = await request.post(api + endpoint + '/publish', { headers, data: { review_digest: (await seed.json()).review_digest } });
  expect(publication.status()).toBe(200);
  const publicEdition = async () => (await request.get(api + '/api/articles/' + slug)).json();
  const publicCitations = async () => (await publicEdition()).wisdom_claim_uses.map((use: { claim_id: string }) => use.claim_id);

  await page.context().route('**/*', route => new URL(route.request().url()).origin === origin ? route.fallback() : route.abort());
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url());
    const response = await route.fetch({ url: api + url.pathname + url.search });
    await route.fulfill({ response });
  });
  await page.route('**/src/pages/wisdom/wisdomPilotData.ts*', route => route.fulfill({
    contentType: 'text/javascript',
    body: `const data = ${JSON.stringify({ pages, claims, sources: [], usesFixtures: true })};
      export const WISDOM_PILOT_PREVIEW = true;
      export const loadWisdomPilotData = async () => data;
      export const useWisdomPilotData = () => data;`,
  }));
  await page.addInitScript(jwt => localStorage.setItem('teajia_token', jwt), token);
  await page.goto(site + '/admin/magazine');
  await page.getByRole('button', { name: new RegExp(title) }).click();
  await page.getByRole('button', { name: 'Wisdom', exact: true }).click();
  const pane = page.getByRole('region', { name: 'Wisdom claims' });
  await expect(pane.locator('[data-claim-use="synthetic-kiln:definition"]')).toContainText('Fixture kiln claim');
  await pane.getByRole('searchbox', { name: 'Search every claim' }).fill('Fixture cup claim');

  let releaseSave = () => {};
  const holdSave = new Promise<void>(resolve => { releaseSave = resolve; });
  let pendingBody = false;
  let sentCitations = 0;
  await page.route('**' + endpoint, async route => {
    if (route.request().method() !== 'PUT') return route.fallback();
    pendingBody = true;
    await holdSave;
    return route.fallback();
  });
  await page.route('**' + citationPath, route => {
    if (route.request().method() === 'PUT') sentCitations += 1;
    return route.fallback();
  });

  await page.getByPlaceholder('Paragraph text…').first().fill(revisedLegacy);
  await page.getByRole('button', { name: 'Add block' }).click();
  await page.getByRole('button', { name: 'Paragraph', exact: true }).click();
  await page.getByPlaceholder('Paragraph text…').last().fill(newPassage);
  await pane.getByRole('combobox', { name: 'Block', exact: true }).selectOption({ label: 'Block 2 · ' + newPassage });
  const citationWrite = page.waitForResponse(response => new URL(response.url()).pathname === citationPath && response.request().method() === 'PUT');
  await pane.locator('[data-add-claim="synthetic-cup:definition"]').click();
  try {
    await expect.poll(() => pendingBody).toBe(true);
    expect(sentCitations).toBe(0);
    await expect(page.getByRole('button', { name: 'Publish changes' })).toBeDisabled();
    expect(await publicCitations()).toEqual([kiln]);
    const liveBody = JSON.stringify((await publicEdition()).blocks);
    expect(liveBody).not.toContain(newPassage);
    expect(liveBody).not.toContain(revisedLegacy);
  } finally {
    releaseSave();
  }
  const staged = await citationWrite;
  expect(staged.status()).toBe(200);
  const priorDigest = staged.request().postDataJSON().review_digest;
  const pending = await staged.json();
  expect(pending.uses.map((use: { block_index: number; claim_id: string }) => [use.block_index, use.claim_id])).toEqual([[0, kiln], [1, cup]]);
  expect(pending.review_digest).not.toBe(priorDigest);
  expect(await publicCitations()).toEqual([kiln]);
  const reverse = await request.get(api + '/api/wisdom/claim-uses/articles?page_id=synthetic-cup');
  expect((await reverse.json()).articles.map((row: { slug: string }) => row.slug)).not.toContain(slug);

  const stale = await request.post(api + endpoint + '/publish', { headers, data: { review_digest: priorDigest } });
  expect(stale.status()).toBe(409);
  await page.getByRole('button', { name: 'Publish changes' }).click();
  await expect.poll(publicCitations).toEqual([kiln, cup]);
  const liveBody = JSON.stringify((await publicEdition()).blocks);
  expect(liveBody).toContain(newPassage);
  expect(liveBody).toContain(revisedLegacy);

  await page.goto(site + '/article/' + slug);
  const publishedLink = page.getByRole('link', { name: 'Fixture cup claim' });
  await expect(publishedLink).toHaveAttribute('href', '/wisdom/named/synthetic-cup');
  // Let already-matched loopback requests finish before Playwright disposes
  // their response bodies. The context's off-origin guard stays installed.
  await page.unrouteAll({ behavior: 'wait' });
});
