import { expect, test } from './fixtures';

const api = process.env.TEAJIA_EDITORIAL_PILOT_API;
const site = process.env.PLAYWRIGHT_BASE_URL;
test.use({ launchOptions: { args: ['--mute-audio'] }, serviceWorkers: 'block' });
test.skip(!api || !site, 'Uses the isolated in-memory Magazine Worker and Vite fixture.');

test('a slow earlier selection cannot replace the newer article open in the editor', async ({ page, request }) => {
  for (const origin of [api!, site!]) expect(new URL(origin).hostname).toBe('127.0.0.1');
  const login = await request.post(api + '/api/auth/login', { data: { identifier: 'sandbox', password: 'sandbox' } });
  expect(login.status()).toBe(200);
  const { token } = await login.json();
  const headers = { Authorization: 'Bearer ' + token, 'X-Teajia-Account': 'acc_teajia_bali' };
  const seed = crypto.randomUUID().slice(0, 8);
  const create = async (part: 'A' | 'B') => {
    const title = `Synthetic ${seed} edition ${part}`;
    const response = await request.post(api + '/api/admin/articles', { headers, data: { title, slug: `synthetic-${seed}-${part.toLowerCase()}` } });
    expect(response.status()).toBe(201);
    return { title, id: (await response.json()).id as string };
  };
  const [earlier, selected] = await Promise.all([create('A'), create('B')]);
  const origin = new URL(site!).origin;
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.addInitScript(jwt => localStorage.setItem('teajia_token', jwt), token);
  let earlierStarted = false;
  let releaseEarlier = () => {};
  const pending = new Promise<void>(resolve => { releaseEarlier = resolve; });
  const earlierEndpoint = '/api/admin/articles/' + earlier.id;
  await page.route('**' + earlierEndpoint, async route => {
    const response = await route.fetch();
    expect(response.status()).toBe(200);
    earlierStarted = true;
    await pending;
    await route.fulfill({ response });
  });

  await page.goto(site + '/admin/magazine');
  await page.getByRole('button', { name: new RegExp(earlier.title) }).click();
  try {
    await expect.poll(() => earlierStarted).toBe(true);
    await page.getByRole('button', { name: new RegExp(selected.title) }).click();
    const title = page.getByPlaceholder('Article title');
    await expect(title).toHaveValue(selected.title);
    const late = page.waitForResponse(response => new URL(response.url()).pathname === earlierEndpoint);
    releaseEarlier();
    await (await late).finished();
    await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
    await expect(title).toHaveValue(selected.title);
  } finally {
    releaseEarlier();
  }

  await page.getByTitle('Close', { exact: true }).click();
  let secondStarted = false;
  let finishSecond = () => {};
  const secondPending = new Promise<void>(resolve => { finishSecond = resolve; });
  await page.route('**' + earlierEndpoint, async route => {
    const response = await route.fetch();
    secondStarted = true;
    await secondPending;
    await route.fulfill({ response });
  });
  await page.getByRole('button', { name: new RegExp(earlier.title) }).click();
  try {
    await expect.poll(() => secondStarted).toBe(true);
    await page.getByRole('button', { name: 'New article', exact: true }).click();
    const title = page.getByPlaceholder('Article title');
    await expect(title).toHaveValue('');
    const late = page.waitForResponse(response => new URL(response.url()).pathname === earlierEndpoint);
    finishSecond();
    await (await late).finished();
    await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
    await expect(title).toHaveValue('');
  } finally {
    finishSecond();
  }
});
