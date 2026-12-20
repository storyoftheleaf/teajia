import { createServer } from 'node:http';
import { expect, test, type Page } from './fixtures';

const upstream = process.env.TEAJIA_SAME_ORIGIN_EDITORIAL_SITE;
const api = process.env.TEAJIA_EDITORIAL_PILOT_API;
test.use({ launchOptions: { args: ['--mute-audio'] }, serviceWorkers: 'allow', viewport: { width: 390, height: 800 } });
test.skip(!upstream, 'Uses the local same-origin Vite fixture through a temporary synthetic cache server.');

const slug = 'synthetic-dust-and-lamp';
const articlePath = '/api/articles/' + slug;
const issuePath = '/api/read/editorial-issue';
const publicationPath = '/api/public/read/publish-state';
const title = 'A Fixture About Dust and the Lamp';
const curatedPath = '/read/porcelain-and-tea';
const curatedTitle = 'A Fictional Note About a Porcelain Lamp';
const oldCache = 'synthetic-legacy-api-cache';
const magazineAdminReads = /^\/api\/admin\/(?:articles(?:\/[^/]+)?|contributor-options)$/;

// Matches the former broad NetworkFirst behavior for the named editorial GETs.
const legacyServiceWorker = (paths: RegExp) => `
const watched = new RegExp(${JSON.stringify(paths.source)});
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || !watched.test(new URL(event.request.url).pathname)) return;
  event.respondWith((async () => {
    const cache = await caches.open(${JSON.stringify(oldCache)});
    try {
      const response = await fetch(event.request);
      if (response.ok) await cache.put(event.request, response.clone());
      return response;
    } catch (error) {
      const cached = await cache.match(event.request);
      if (cached) return cached;
      throw error;
    }
  })());
});
`;

async function withLegacyCache(page: Page, paths: RegExp, read: (url: URL) => Response | 'disconnect' | undefined,
  run: (origin: string) => Promise<void>) {
  expect(new URL(upstream!).hostname).toBe('127.0.0.1');
  const server = createServer(async (request, response) => {
    const url = new URL(request.url!, 'http://127.0.0.1');
    try {
      let result: Response | 'disconnect' | undefined;
      if (url.pathname === '/__legacy-magazine-install') {
        result = new Response('<!doctype html><title>Synthetic browser cache fixture</title>', { headers: { 'Content-Type': 'text/html' } });
      } else if (url.pathname === '/__legacy-magazine-worker.js') {
        result = new Response(legacyServiceWorker(paths), { headers: { 'Content-Type': 'application/javascript', 'Cache-Control': 'no-store' } });
      } else {
        result = read(url);
      }
      if (result === 'disconnect') {
        response.destroy();
        return;
      }
      if (!result) {
        const method = request.method;
        const headers = new Headers(request.headers as Record<string, string>);
        for (const name of ['host', 'content-length', 'accept-encoding', 'connection']) headers.delete(name);
        const chunks: Buffer[] = [];
        if (method !== 'GET' && method !== 'HEAD') for await (const chunk of request) chunks.push(chunk);
        result = await fetch(new URL(url.pathname + url.search, upstream!), {
          method, headers, body: chunks.length ? Buffer.concat(chunks) : undefined, redirect: 'manual',
        });
      }
      const headers = new Headers(result.headers);
      for (const name of ['content-length', 'content-encoding', 'connection', 'transfer-encoding', 'keep-alive']) headers.delete(name);
      response.writeHead(result.status, Object.fromEntries(headers));
      response.end(Buffer.from(await result.arrayBuffer()));
    } catch {
      response.writeHead(502).end();
    }
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (typeof address !== 'object' || !address) throw new Error('Synthetic cache server did not bind.');
  const origin = 'http://127.0.0.1:' + address.port;
  try {
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.goto(origin + '/__legacy-magazine-install');
    await page.evaluate(async () => {
      await navigator.serviceWorker.register('/__legacy-magazine-worker.js');
      await navigator.serviceWorker.ready;
    });
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
    await run(origin);
  } finally {
    server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
}

const cachedPaths = (page: Page) => page.evaluate(async name =>
  (await (await caches.open(name)).keys()).map(entry => new URL(entry.url).pathname), oldCache);

const readRoutes = new RegExp('^(?:' + [articlePath, issuePath, publicationPath].join('|') + ')$');

test('an installed legacy browser cache cannot grant access to unverified Magazine editions', async ({ page }) => {
  test.setTimeout(65_000);
  let authority: 'public' | 'interrupted' | 'withdrawn' = 'public';
  const checks: string[] = [];
  const send = (json: unknown, status = 200) => Response.json(json, { status, headers: { 'Cache-Control': 'no-store' } });
  await withLegacyCache(page, readRoutes, url => {
    if (url.pathname === '/src/pages/read/CraftRenewalPorcelain.tsx') return new Response(`
      import React from '/node_modules/.vite/deps/react.js';
      export default function Fixture() {
        return React.createElement('h1', null, ${JSON.stringify(curatedTitle)});
      }`, { headers: { 'Content-Type': 'text/javascript' } });
    if (readRoutes.test(url.pathname)) {
      checks.push(url.pathname);
      if (authority === 'interrupted') return 'disconnect';
      if (url.pathname === publicationPath) return send({ states: { [curatedPath]: authority === 'public' ? 'live' : 'draft' } });
      if (url.pathname === issuePath) return send({ story: authority === 'public' ? { title, slug } : null });
      if (authority === 'withdrawn') return send({ error: 'Article not found' }, 404);
      return send({
        id: slug, slug, title, status: 'published', published_at: '2026-12-08', layout_template: 'immersive_scroll', tags: [],
        blocks: [{ type: 'cover', title }, { type: 'intro', text: 'This synthetic manuscript describes a workshop.' }],
      });
    }
    if (url.pathname.startsWith('/api/')) return send([]);
  }, async origin => {
    await page.goto(origin + curatedPath);
    const curated = page.getByRole('heading', { name: curatedTitle });
    await expect(curated).toBeVisible();
    await page.goto(origin + '/read');
    await page.getByRole('link', { name: title }).click();
    const cover = page.getByRole('heading', { name: title });
    await expect(cover).toBeVisible();
    expect(await cachedPaths(page)).toEqual(expect.arrayContaining([articlePath, issuePath, publicationPath]));

    authority = 'interrupted';
    await page.reload();
    expect(await page.evaluate(() => navigator.onLine)).toBe(true);
    await expect(page.getByText('Article not found', { exact: true })).toBeVisible({ timeout: 16_000 });
    await expect(cover).toHaveCount(0);
    expect(checks.filter(path => path === articlePath).length).toBeGreaterThan(1);

    const priorIssueChecks = checks.filter(path => path === issuePath).length;
    await page.goto(origin + '/read');
    await expect.poll(() => checks.filter(path => path === issuePath).length).toBeGreaterThanOrEqual(priorIssueChecks + 2);
    await expect(page.getByRole('link', { name: title })).toHaveCount(0);

    await page.goto(origin + curatedPath);
    await expect(page.getByText('Article not found', { exact: true })).toBeVisible();
    await expect(curated).toHaveCount(0);

    authority = 'withdrawn';
    await page.goto(origin + '/article/' + slug);
    await expect(page.getByText('Article not found', { exact: true })).toBeVisible();
    await expect(cover).toHaveCount(0);
  });
});

test('a legacy cache cannot supply the prior owner’s private Magazine list or detail to the next owner', async ({ page, request }) => {
  test.skip(!api, 'Needs the two disposable signed accounts in the local editorial Worker.');
  test.setTimeout(65_000);
  expect(new URL(api!).hostname).toBe('127.0.0.1');
  const [first, second] = await Promise.all([
    { identifier: 'sandbox', account: 'acc_teajia_bali' },
    { identifier: 'sandbox-magazine-second', account: 'acc_fixture_magazine_second' },
  ].map(async ({ identifier, account }) => {
    const login = await request.post(api + '/api/auth/login', { data: { identifier, password: 'sandbox' } });
    expect(login.status()).toBe(200);
    const { token } = await login.json();
    return { token, headers: { Authorization: 'Bearer ' + token, 'X-Teajia-Account': account } };
  }));

  const makeDraft = async (label: string, headers: typeof first.headers) => {
    const title = 'Synthetic cached ' + label + ' ' + crypto.randomUUID().slice(0, 8);
    const response = await request.post(api + '/api/admin/articles', {
      headers, data: { title, slug: 'synthetic-cached-' + crypto.randomUUID() },
    });
    expect(response.status()).toBe(201);
    const { id } = await response.json();
    return { title, id };
  };
  const a = await makeDraft('prior draft', first.headers);
  const b = await makeDraft('next draft', second.headers);
  const list = '/api/admin/articles';
  const detail = list + '/' + a.id;
  let disconnected = false;
  const failedPaths: string[] = [];
  await withLegacyCache(page, magazineAdminReads, url => {
    if (!disconnected || !magazineAdminReads.test(url.pathname)) return;
    failedPaths.push(url.pathname);
    return 'disconnect';
  }, async origin => {
    await page.evaluate(token => localStorage.setItem('teajia_token', token), first.token);
    await page.goto(origin + '/admin/magazine?article=' + a.id);
    const field = page.getByPlaceholder('Article title');
    await expect(field).toHaveValue(a.title);
    await expect.poll(() => cachedPaths(page)).toEqual(expect.arrayContaining([list, detail, '/api/admin/contributor-options']));

    disconnected = true;
    await page.evaluate(async token => {
      const apiPath = '/src/lib/api.ts';
      const { setToken, hydrateAccountStateFromToken } = await import(apiPath);
      setToken(token);
      hydrateAccountStateFromToken();
    }, second.token);
    await expect(field).toHaveCount(0);
    await expect.poll(() => failedPaths.filter(path => path === list).length).toBeGreaterThanOrEqual(2);
    await expect.poll(() => failedPaths.filter(path => path === detail).length).toBeGreaterThanOrEqual(2);
    await expect(page.getByRole('button', { name: new RegExp(a.title) })).toHaveCount(0);
    await expect(page.getByText('Could not load the full article.')).toBeVisible({ timeout: 16_000 });

    disconnected = false;
    await page.goto(origin + '/admin/magazine?article=' + b.id);
    await expect(field).toHaveValue(b.title);
    expect((await (await request.get(api + detail, { headers: first.headers })).json()).title).toBe(a.title);
  });
});

test('an installed legacy cache cannot reopen an unverified private Wisdom citation list', async ({ page, request }) => {
  test.skip(!api, 'Needs the disposable signed editor in the local editorial Worker.');
  test.setTimeout(65_000);
  await page.setViewportSize({ width: 1280, height: 830 });
  expect(new URL(api!).hostname).toBe('127.0.0.1');
  const login = await request.post(api + '/api/auth/login', { data: { identifier: 'sandbox', password: 'sandbox' } });
  expect(login.status()).toBe(200);
  const { token } = await login.json();
  const headers = { Authorization: 'Bearer ' + token, 'X-Teajia-Account': 'acc_teajia_bali' };
  const created = await request.post(api + '/api/admin/articles', { headers, data: {
    title: 'Synthetic private citation ' + crypto.randomUUID().slice(0, 8),
    slug: 'synthetic-private-citation-' + crypto.randomUUID(),
    blocks: [{ type: 'paragraph', text: 'A fictional private paragraph for the cache fixture.' }],
  } });
  expect(created.status()).toBe(201);
  const draft = await created.json();
  const citation = '/api/admin/articles/' + draft.id + '/wisdom-claim-uses';
  const claim = 'synthetic-private-workshop:definition';
  const seed = await request.put(api + citation, { headers, data: {
    review_digest: draft.review_digest,
    uses: [{ block_index: 0, claim_id: claim, rev_used: 1, use_kind: 'prose' }],
  } });
  expect(seed.status()).toBe(200);

  let disconnected = false;
  const queried = new Set<string>();
  await withLegacyCache(page, /^\/api\/admin\/articles\/[^/]+\/wisdom-claim-uses$/, url => {
    if (url.pathname !== citation) return;
    queried.add(url.search);
    if (disconnected) return 'disconnect';
  }, async origin => {
    await page.evaluate(jwt => localStorage.setItem('teajia_token', jwt), token);
    const editor = origin + '/admin/magazine?article=' + draft.id;
    const wisdom = page.getByRole('button', { name: 'Wisdom', exact: true });
    const pane = page.getByRole('region', { name: 'Wisdom claims' });
    const row = pane.getByRole('listitem').filter({ hasText: claim });
    await page.goto(editor);
    await wisdom.click();
    await expect(row).toBeVisible({ timeout: 15_000 });
    await expect.poll(() => cachedPaths(page)).toContain(citation);

    disconnected = true;
    await page.reload();
    await wisdom.click();
    await expect(pane.getByText('The claim uses could not be loaded.')).toBeVisible({ timeout: 16_000 });
    await expect(row).toHaveCount(0);
    expect([...queried].length).toBeGreaterThanOrEqual(2);
    expect([...queried].every(query => query.includes('_editorial_check='))).toBe(true);
    expect(await cachedPaths(page)).toContain(citation);
  });
});
