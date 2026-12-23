import { expect, stubBrowserServices, test, type Page } from '../fixtures';
import { REVIEW_API, REVIEW_SITE, signIn } from './helpers';

const ORIGINAL = 'Fixture archive note about roasted barley.';
const EDITED = 'Fixture archive note revised after returning.';

async function fixtureGuest(page: Page, name: string) {
  await page.context().route('**/*', route => [REVIEW_SITE, REVIEW_API].includes(new URL(route.request().url()).origin)
    ? route.continue()
    : route.abort());
  await stubBrowserServices(page.context());
  const session = await signIn(page, name);
  expect(session.account).toBe('');
}

test('a guest opens and edits their own reflection in Your sits without a shop membership', async ({ page, browser }) => {
  expect(new URL(REVIEW_SITE).hostname).toBe('localhost');
  expect(new URL(REVIEW_API).hostname).toBe('127.0.0.1');
  await fixtureGuest(page, 'mei');
  await page.goto('/m/ft-magic-mei');
  const reflection = page.getByRole('region', { name: 'Private reflection', exact: true });
  const note = reflection.getByRole('textbox', { name: 'Only you can read this' });
  await expect(note).toBeVisible();
  const bounds = await note.boundingBox();
  expect(bounds!.x).toBeGreaterThan(0);
  expect(bounds!.x + bounds!.width).toBeLessThan(page.viewportSize()!.width);
  await note.fill(ORIGINAL);
  await reflection.getByRole('button', { name: 'Save reflection' }).click();
  await expect(reflection.getByRole('status')).toHaveText('Private reflection saved');
  await reflection.getByRole('link', { name: 'Your tables', exact: true }).click();
  await expect(page).toHaveURL(/\/account\/sits$/);

  const archive = page.getByRole('region', { name: 'Private session archive', exact: true });
  await expect(archive.getByText(ORIGINAL, { exact: true })).toBeVisible({ timeout: 4000 });
  await archive.getByRole('button', { name: 'Edit reflection', exact: true }).click();
  const editor = archive.getByRole('textbox', { name: 'Only you can read this' });
  await editor.fill(EDITED);
  let attempts = 0;
  await page.route(/\/api\/me\/session-reflections\/[^?]+\?scope=person$/, async route => {
    const saved = await route.fetch();
    expect(saved.ok()).toBe(true);
    if (++attempts === 1) return route.fulfill({ status: 502, json: { error: 'Fixture reply lost after saving' } });
    await route.fulfill({ response: saved });
  });
  const save = archive.getByRole('button', { name: 'Save reflection', exact: true });
  await save.click();
  await expect(archive.getByText('Fixture reply lost after saving', { exact: true })).toBeVisible();
  await expect(editor).toHaveValue(EDITED);
  await save.click();
  await expect.poll(() => attempts).toBe(2);
  await expect(editor).toHaveCount(0);
  await expect(archive.getByText(EDITED, { exact: true })).toBeVisible();

  // A cancelled edit must not leave its error attached to the saved reflection.
  const edit = archive.getByRole('button', { name: 'Edit reflection', exact: true });
  await edit.click();
  await editor.fill('An unsaved draft.');
  await page.route(/\/api\/me\/session-reflections\/[^?]+\?scope=person$/, route =>
    route.fulfill({ status: 503, json: { error: 'Synthetic save interruption' } }), { times: 1 });
  await save.click();
  await expect(archive.getByRole('status')).toBeVisible();
  await archive.getByRole('button', { name: 'Cancel', exact: true }).click();
  await edit.click();
  await expect(editor).toHaveValue(EDITED);
  await expect(archive.getByRole('status')).toHaveCount(0);
  await archive.getByRole('button', { name: 'Cancel', exact: true }).click();

  const other = await browser.newContext({ baseURL: REVIEW_SITE, viewport: page.viewportSize(), isMobile: true, hasTouch: true });
  try {
    const peer = await other.newPage();
    await fixtureGuest(peer, 'sol');
    const ownArchive = peer.waitForResponse(response => new URL(response.url()).pathname === '/api/me/session-reflections');
    await peer.goto('/account/sits');
    await expect(peer.getByTestId('your-sits-past')).toBeVisible();
    expect(await (await ownArchive).json()).toEqual({ reflections: [] });
    await expect(peer.getByText(EDITED, { exact: true })).toHaveCount(0);
  } finally {
    await other.close();
  }

  await page.goBack();
  await expect(note).toHaveValue(EDITED);
  await reflection.getByRole('link', { name: 'Your tables', exact: true }).click();
  await page.reload();
  await expect(archive.getByText(EDITED, { exact: true })).toBeVisible();
});
