/**
 * Launch 4, slice K4, "Add your table", at phone size, with mocked routes
 * (https://github.com/storyoftheleaf/teajia/blob/4eb502f99c40509176472e9fede440243d23e3ef/todo/plans/guests-and-tea-masters-launch-4-run.md, hard question 4).
 *
 * On their own page, a host names one saved place as their table and writes
 * the area people see, then undoes it. Opening the chooser is a step in the
 * address, so back closes it. The page asks the host for the area only.
 *
 * Both switches are on (2026-11-27); skipped only on a site started with
 * either one set to false.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { writeTableCard } from './helpers/tableCard';

test.skip(
  process.env.VITE_FEW_HOSTS_OPEN === 'false' || process.env.VITE_YOUR_TABLE_PLACE_OPEN === 'false',
  'Skipped on a site started with VITE_FEW_HOSTS_OPEN=false or VITE_YOUR_TABLE_PLACE_OPEN=false',
);
test.use({ viewport: { width: 390, height: 844 } });

const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
const token = [encode({ alg: 'HS256', typ: 'JWT' }), encode({
  sub: 'ana', email: 'ana@example.test', name: 'Ana Host', role: 'user', memberships: [],
  active_account_id: null, exp: Math.floor(Date.now() / 1000) + 3600,
}), 'signature'].join('.');

type Place = { id: string; name: string; area_hint: string | null; is_table: boolean; shown?: boolean; photo_url?: string | null };
const picture = readFileSync(path.join(process.cwd(), 'public', 'icon-192.png'));

async function noSideScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

async function openHostPage(page: Page, places: Place[]) {
  const state = { places, puts: [] as unknown[], adds: [] as unknown[], shows: [] as unknown[], deletes: 0, photos: [] as string[], made: [] as Record<string, unknown>[],
    pages: {} as Record<string, { page: { line: string | null; room: string | null; table: string | null; pour: string | null; photos: string[] }; shown: boolean }> };
  await page.addInitScript(jwt => localStorage.setItem('teajia_token', jwt), token);
  await page.route('**/api/**', async route => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    const method = request.method();
    if (pathname === '/api/me/hosting') return route.fulfill({ json: { approved: true, account_id: 'ana-personal', doors: ['request', 'link'] } });
    if (pathname === '/api/me/your-table' && method === 'GET') return route.fulfill({ json: { places: state.places } });
    if (pathname === '/api/me/your-table' && method === 'PUT') {
      const body = request.postDataJSON() as { place_id: string; area_hint: string };
      state.puts.push(body);
      // Several tea spaces are allowed: the others stay as they are.
      state.places = state.places.map(place => place.id === body.place_id
        ? { ...place, is_table: true, area_hint: body.area_hint }
        : place);
      return route.fulfill({ json: { places: state.places } });
    }
    // Each space's public page (2026-12-04): words, photographs and whether it is shown.
    const pageRoute = pathname.match(/^\/api\/me\/your-table\/([^/]+)\/page(\/photos)?$/);
    if (pageRoute) {
      const id = decodeURIComponent(pageRoute[1]);
      const current = state.pages[id] ?? { page: { line: null, room: null, table: null, pour: null, photos: [] as string[] }, shown: false };
      if (pageRoute[2] && method === 'POST') {
        state.photos.push(`POST ${id}`);
        current.page = { ...current.page, photos: [...current.page.photos, `https://media.teajia.co/accounts/ana-personal/tea-space-pages/${id}-${state.photos.length}.jpg`] };
      } else if (method === 'PUT') {
        const body = request.postDataJSON() as Record<string, unknown>;
        if (typeof body.shown === 'boolean') { state.shows.push({ id, shown: body.shown }); current.shown = body.shown; }
        const { shown: _shown, ...words } = body;
        current.page = { ...current.page, ...words } as typeof current.page;
      }
      state.pages[id] = current;
      const place = state.places.find(one => one.id === id);
      if (!place) return route.fulfill({ status: 404, json: { error: 'That is not one of your tea spaces.' } });
      return route.fulfill({ status: method === 'POST' ? 201 : 200, json: { ...current, name: place.name, area: place.area_hint } });
    }
    if (pathname === '/api/me/tables' && method === 'POST') {
      state.made.push(request.postDataJSON() as Record<string, unknown>);
      return route.fulfill({ status: 201, json: { id: 't-new', slug: 't-new', link: 'https://teajia.test/t/t-new' } });
    }
    if (pathname === '/api/me/tables' && method === 'GET') return route.fulfill({ json: { tables: [] } });
    if (pathname === '/api/me/your-table' && method === 'POST') {
      const body = request.postDataJSON() as { name: string; area_hint: string };
      state.adds.push(body);
      state.places = [...state.places, { id: `p-new-${state.adds.length}`, name: body.name, area_hint: body.area_hint, is_table: true }];
      return route.fulfill({ json: { places: state.places } });
    }
    if (pathname === '/api/me/your-table' && method === 'DELETE') {
      state.deletes += 1;
      const placeId = new URL(request.url()).searchParams.get('place_id');
      state.places = state.places.map(place => (!placeId || place.id === placeId) ? { ...place, is_table: false } : place);
      return route.fulfill({ json: { places: state.places } });
    }
    if (pathname.startsWith('/api/media/')) return route.fulfill({ contentType: 'image/png', body: picture });
    return route.fulfill({ json: {} });
  });
  await page.goto('/account/host?set=1');
  await expect(page.getByTestId('table-card')).toBeVisible();
  return state;
}

test('a host chooses a saved place as their table, writes its area, and undoes it', async ({ page }) => {
  const state = await openHostPage(page, [
    { id: 'p-home', name: 'Home', area_hint: null, is_table: false },
    { id: 'p-studio', name: 'Studio', area_hint: null, is_table: false },
  ]);
  const section = page.getByTestId('your-table');
  await expect(section.getByText('Name one of your places as your tea space.', { exact: false })).toBeVisible();

  await section.getByRole('button', { name: 'Add your tea space' }).click();
  await expect(page).toHaveURL(/[?&]your-table=choose/);
  // Back closes the chooser: it is a step in the address.
  await page.goBack();
  await expect(section.getByTestId('your-table-choose')).toHaveCount(0);
  await page.goForward();
  const chooser = section.getByTestId('your-table-choose');
  await expect(chooser).toBeVisible();

  await chooser.getByLabel('Studio').check();
  const save = chooser.getByRole('button', { name: 'Make this my tea space' });
  await expect(save).toBeDisabled();
  await chooser.getByLabel('The area people see').fill('Ubud, near the market');
  await noSideScroll(page);
  await save.click();

  expect(state.puts).toEqual([{ place_id: 'p-studio', area_hint: 'Ubud, near the market' }]);
  const chosen = section.getByTestId('your-table-chosen');
  await expect(chosen.getByTestId('tea-space-card')).toContainText('Studio');
  await expect(chosen.getByTestId('tea-space-card')).toContainText('Ubud, near the market');
  await expect(page).not.toHaveURL(/your-table=/);
  await noSideScroll(page);

  await chosen.getByRole('button', { name: 'Undo' }).click();
  expect(state.deletes).toBe(1);
  await expect(section.getByRole('button', { name: 'Add your tea space' })).toBeVisible();
  await expect(section.getByTestId('your-table-chosen')).toHaveCount(0);
});

test('a host with no saved place names a tea space inside the card, and the table is set in it', async ({ page }) => {
  const state = await openHostPage(page, []);
  // Nothing under the card until there is a space: the card's space tray is where it is named.
  await expect(page.getByTestId('your-table')).toHaveCount(0);
  const card = page.getByTestId('table-card');

  await card.getByRole('button', { name: 'A space' }).click();
  await card.getByTestId('table-card-add-space').click();
  const form = card.getByTestId('table-card-space-form');
  const save = form.getByRole('button', { name: 'Keep this space' });
  await expect(save).toBeDisabled();
  await form.getByLabel('Its name').fill('The garden room');
  await form.getByLabel('The area people see').fill('Ubud, near the market');
  await noSideScroll(page);
  await save.click();

  expect(state.adds).toEqual([{ name: 'The garden room', area_hint: 'Ubud, near the market' }]);
  await expect(card.getByText('at The garden room')).toBeVisible();
  await expect(page.getByLabel('Area', { exact: true })).toHaveValue('Ubud, near the market');

  // Under the card, off the tea spaces page until the host turns it on, on its own page.
  const section = page.getByTestId('your-table');
  const space = section.getByTestId('tea-space').getByTestId('tea-space-card');
  await expect(space).toContainText('not shown yet');
  await expect(space).toHaveAttribute('href', '/tea-houses/space/p-new-1');

  // A second space sits beside the first.
  await card.getByRole('button', { name: 'Other spaces' }).click();
  await card.getByTestId('table-card-add-space').click();
  await form.getByLabel('Its name').fill('The tea room');
  await form.getByLabel('The area people see').fill('Ubud, near the market');
  await form.getByRole('button', { name: 'Keep this space' }).click();
  await expect(card.getByText('at The tea room')).toBeVisible();
  await expect(section.getByTestId('tea-space')).toHaveCount(2);

  // Undo takes off only that one.
  await section.getByTestId('tea-space').filter({ hasText: 'The tea room' }).getByRole('button', { name: 'Undo' }).click();
  await expect(section.getByTestId('tea-space')).toHaveCount(1);
  await expect(section.getByTestId('tea-space-card')).toContainText('The garden room');
});

test('a new table is made in the tea space picked', async ({ page }) => {
  const state = await openHostPage(page, [
    { id: 'p-garden', name: 'The garden room', area_hint: 'Ubud, near the market', is_table: true },
    { id: 'p-studio', name: 'The studio', area_hint: 'Ubud, by the river', is_table: true },
  ]);
  // Two spaces: the host picks one, and the area follows the space.
  const card = page.getByTestId('table-card');
  await expect(card.getByText('at The garden room')).toBeVisible();
  await page.getByRole('button', { name: 'Other spaces' }).click();
  await card.getByRole('button', { name: 'The studio' }).click();
  await expect(page.getByLabel('Area', { exact: true })).toHaveValue('Ubud, by the river');
  await writeTableCard(page, { date: new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10), time: '16:00' });
  await noSideScroll(page);
  await page.getByRole('button', { name: 'Make the table' }).click();
  await expect.poll(() => state.made.length).toBe(1);
  expect(state.made[0]).toMatchObject({ place_id: 'p-studio', area: 'Ubud, by the river' });
});

test('with one tea space, the table is made there without asking', async ({ page }) => {
  const state = await openHostPage(page, [{ id: 'p-garden', name: 'The garden room', area_hint: 'Ubud, near the market', is_table: true }]);
  await expect(page.getByTestId('table-card').getByText('at The garden room')).toBeVisible();
  await writeTableCard(page, { date: new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10), time: '16:00' });
  await page.getByRole('button', { name: 'Make the table' }).click();
  await expect.poll(() => state.made.length).toBe(1);
  expect(state.made[0]).toMatchObject({ place_id: 'p-garden' });
});

test('a tea space is written on its own page, as people will see it: words in place, photographs through the photo editor, shown from there', async ({ page }) => {
  const state = await openHostPage(page, [{ id: 'p-garden', name: 'The garden room', area_hint: 'Ubud, near the market', is_table: true }]);
  await page.getByTestId('tea-space-card').click();
  await expect(page).toHaveURL(/\/tea-houses\/space\/p-garden$/);
  const bar = page.getByTestId('tea-space-owner-bar');
  await expect(bar).toBeVisible();
  await expect(page.getByRole('heading', { name: 'The garden room', level: 1 })).toBeVisible();
  await expect(page.getByText('A tea space · Ubud, near the market')).toBeVisible();

  // Words where they show, saved on leaving them.
  await page.getByTestId('tea-space-edit-line').fill('A low table by a window onto the garden.');
  await page.getByTestId('tea-space-edit-room').click();
  await expect.poll(() => state.pages['p-garden']?.page.line).toBe('A low table by a window onto the garden.');

  // Two photographs at once, each framed in the editor, then uploaded.
  await page.getByTestId('tea-space-edit-photos').getByTestId('way-step-photo-picker-1').setInputFiles([
    { name: 'room.png', mimeType: 'image/png', buffer: picture },
    { name: 'table.png', mimeType: 'image/png', buffer: picture },
  ]);
  for (const n of [1, 2]) {
    const editor = page.getByRole('dialog', { name: `Photograph for The garden room (${n} of 2)` });
    await expect(editor).toBeVisible();
    await editor.getByRole('button', { name: 'Use photograph' }).click();
  }
  await expect.poll(() => state.photos).toEqual(['POST p-garden', 'POST p-garden']);
  await expect(page.getByRole('img', { name: 'The cover of The garden room' })).toHaveAttribute('src', /p-garden-1\.jpg/);

  await bar.getByTestId('tea-space-shown').click();
  await expect.poll(() => state.shows).toEqual([{ id: 'p-garden', shown: true }]);
  await page.getByRole('button', { name: 'Take out photograph 1' }).click();
  await expect.poll(() => state.pages['p-garden']?.page.photos.length).toBe(1);

  // A photograph already on the page opens in the same editor again, and the edited one takes its place.
  await page.getByRole('button', { name: 'Edit photograph 1' }).click();
  const again = page.getByRole('dialog', { name: 'Edit photograph' });
  await expect(again).toBeVisible();
  await again.getByRole('button', { name: 'Use this' }).click();
  await expect.poll(() => state.pages['p-garden']?.page.photos).toEqual([expect.stringMatching(/p-garden-3\.jpg$/)]);
  await expect(page.getByTestId('tea-space-edit-photo').first()).toBeVisible();
  await noSideScroll(page);
});
