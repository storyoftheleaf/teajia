/**
 * W2: the host, start to finish, across all five launches (rig set `all`, slot 2).
 * Brief: https://github.com/storyoftheleaf/teajia/blob/4eb502f99c40509176472e9fede440243d23e3ef/todo/plans/review-prompts/sol-w2-host-walk.md. Findings: todo/review/findings/W2.md.
 *
 * Two walks: Ana (approved) and Jun (never hosted, so the first-timer path while anyone may host).
 * Every step is one task() so the tap ledger counts it. Every step saves a screenshot at 390 and 1280
 * with the Playwright results. Browser Back then Forward is pressed once on the screen each step ends on.
 *
 * A step that cannot be done the way a person would is recorded and the walk goes on by the next nearest
 * way (named in the note), so one broken step does not hide the ones after it. A finding is a soft
 * assertion carrying its id. Each failed step fails the walk.
 *
 *   set -a; . test-results/review/slot-2.env; set +a
 *   REVIEW_CHROMIUM=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome \
 *     npx playwright test -c tests/review/review.config.ts tests/review/host-walk.spec.ts --trace off
 */
import { mkdirSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page, TestInfo } from '@playwright/test';
import { expect, test } from '../fixtures';
import { expectTableSet, writeTableCard } from '../helpers/tableCard';
import { openYourTable as enterAccount } from '../helpers/navigation';
import { BALI, call, login, noSideScroll, quiet, signIn, task } from './helpers';

const NOTES = join(process.cwd(), 'test-results', 'review', 'w2-notes.jsonl');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mP8z8Dwn4EIwDiqkL4KAcT9GO0U4BxoAAAAAElFTkSuQmCC', 'base64');
const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const RUN = Date.now().toString(36);

type Walk = { page: Page; info: TestInfo; who: string; size: string; ids: Set<string> };

function note(w: Walk, kind: string, text: string) {
  mkdirSync(join(process.cwd(), 'test-results', 'review'), { recursive: true });
  appendFileSync(NOTES, JSON.stringify({ who: w.who, size: w.size, kind, text }) + '\n');
}

/** A finding: a condition that should hold. Recorded, soft-asserted, and the walk goes on. */
function finding(w: Walk, id: string, ok: boolean, text: string) {
  if (!ok) { w.ids.add(id); note(w, 'finding', `${id}: ${text}`); }
  expect.soft(ok, `${id}: ${text}`).toBe(true);
}

async function shot(w: Walk, id: string) {
  if (w.size === 'phone-320') return;
  await w.page.screenshot({
    path: w.info.outputPath(`${w.who}-${w.size}-${id}.png`),
    mask: [w.page.getByTestId('host-assistant-secret-value')],
  });
}

/** Back once, Forward once: the screen must come back to the same address. */
async function backForward(w: Walk, id: string) {
  const here = w.page.url();
  const history = await w.page.evaluate(() => window.history.length).catch(() => 0);
  if (history < 2) return;
  await w.page.goBack({ waitUntil: 'commit' }).catch(() => {});
  await w.page.waitForTimeout(300);
  await w.page.goForward({ waitUntil: 'commit' }).catch(() => {});
  await w.page.waitForTimeout(600);
  if (w.page.url() !== here) note(w, 'history', `${id}: after Back and Forward the address is ${w.page.url()}, not ${here}`);
  expect.soft(w.page.url(), `Back and Forward on step ${id}`).toBe(here);
}

/** One task: count it, look at it, screenshot it, press Back and Forward on it. */
async function step<T>(w: Walk, id: string, name: string, budget: number | { clicks: number; fields?: number }, fn: () => Promise<T>, opts: { history?: boolean } = {}): Promise<T | undefined> {
  let out: T | undefined;
  try {
    out = await task(w.page, `W2 ${w.who} ${id}: ${name}`, budget, fn, w.info);
  } catch (error) {
    const message = String((error as Error).message ?? error).replace(/\u001b\[[0-9;]*m/g, '').split('\n').filter(Boolean).slice(0, 4).join(' / ').slice(0, 420);
    note(w, 'stopped', `${id} ${name}: ${message}`);
    expect.soft(false, `step ${id} (${name}) stopped: ${message}`).toBe(true);
  }
  await noSideScroll(w.page, `${w.who} ${id}`);
  await shot(w, id);
  if (opts.history !== false) await backForward(w, id);
  return out;
}

async function openHome(w: Walk) {
  await w.page.goto('/');
  await expect(w.page.getByRole('link', { name: /^Host a table/ }).filter({ has: w.page.getByRole('heading', { name: 'Host a table' }) })).toBeVisible({ timeout: 90_000 });
}

/** Fills the make-a-table form: day and time are the only things a person must type. */
async function makeTable(w: Walk, opts: { daysAhead: number; door?: 'request' | 'link' | 'open' }) {
  const { page } = w;
  await writeTableCard(page, {
    date: day(opts.daysAhead), time: '16:30',
    door: opts.door === 'link' ? 'Anyone with the link has a seat'
      : opts.door === 'open' ? /^People on Teajia can find/ : undefined,
  });
  const sent = {
    door: await page.getByRole('radio', { checked: true }).getAttribute('data-door'),
    seats: await page.getByTestId('table-card-seats-number').inputValue(),
  };
  await page.getByRole('button', { name: 'Make the table' }).click();
  await expectTableSet(page);
  return sent;
}

async function readyTableId(w: Walk): Promise<string> {
  const href = await w.page.getByRole('link', { name: 'Open the table’s page' }).getAttribute('href');
  return decodeURIComponent((href ?? '').split('/').pop() ?? '');
}

async function formFieldsAsked(w: Walk) {
  return w.page.evaluate(() => {
    const form = document.querySelector('[data-testid="table-card"]');
    if (!form) return [];
    return [...form.querySelectorAll('input, select, textarea')].map(el => {
      const input = el as HTMLInputElement;
      const label = input.closest('label')?.textContent?.trim().slice(0, 50) ?? input.name;
      return `${label} [${input.type}${input.required ? ', required' : ''}${input.defaultValue ? `, default ${input.defaultValue}` : ''}]`;
    });
  });
}

async function openTable(w: Walk, id: string, part?: string) {
  await w.page.goto(`/account/host/${encodeURIComponent(id)}${part ? `?part=${part}` : ''}`);
  await expect(w.page.getByRole('group', { name: 'Parts of the table' })).toBeVisible({ timeout: 20_000 });
  await expect(w.page.getByRole('main')).toHaveCount(1);
}

async function partTab(w: Walk, name: 'Guests' | 'Teas' | 'The way in' | 'After') {
  await w.page.getByRole('group', { name: 'Parts of the table' }).getByRole('button', { name }).click();
}

async function addWayStep(w: Walk, n: number, line: string) {
  const { page } = w;
  await page.getByRole('button', { name: 'Add a step' }).click();
  await page.getByLabel(`Step ${n}`, { exact: true }).fill(line);
  // A real tap on the button opens the file chooser; the picture then opens in the shared editor.
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: `Add the photograph for step ${n}` }).click();
  await (await chooser).setFiles({ name: `step-${n}.png`, mimeType: 'image/png', buffer: PNG });
  const editor = page.getByRole('dialog', { name: `Photograph for step ${n}` });
  await expect(editor).toBeVisible();
  await editor.getByRole('button', { name: 'Use photograph' }).click();
  await expect(editor).toHaveCount(0);
  await expect(page.locator(`[data-way-step="${n}"] img`)).toBeVisible({ timeout: 15_000 });
}

async function openYourTable(w: Walk) {
  await enterAccount(w.page);
  await expect(w.page.getByRole('heading', { name: 'Your Table', exact: true })).toBeVisible();
}

test('A recap can be retried and a slow save preserves continued typing', async ({ page }) => {
  await signIn(page, 'ana');
  const route = '**/api/me/tables/fh-event/recap';
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let interrupted = true;
  await page.route(route, async request => {
    if (request.request().method() === 'GET') {
      if (interrupted) return request.fulfill({ status: 503, json: { error: 'Interrupted' } });
      return request.continue();
    }
    const response = await request.fetch();
    await gate;
    return request.fulfill({ response });
  });
  await page.goto('/account/host/fh-event?part=after');
  const retry = page.getByTestId('load-failed').filter({ hasText: 'recap' }).getByRole('button', { name: 'Try again' });
  await expect(retry).toBeVisible();
  interrupted = false;
  await retry.click();
  const field = page.getByRole('textbox', { name: 'The recap' });
  const form = page.locator('form[data-host-recap]');
  const save = form.getByRole('button', { name: 'Save', exact: true });
  const first = `The first pour, ${RUN}`;
  const latest = `${first}. A late note.`;
  await field.fill(first);
  const sent = page.waitForRequest(r => r.url().endsWith('/fh-event/recap') && r.method() === 'PUT');
  await save.click();
  try {
    await sent;
    await field.fill(latest);
  } finally {
    release();
  }
  await expect(save).toBeEnabled();
  await expect(field).toHaveValue(latest);
  await save.click();
  await expect(form.getByRole('status')).toHaveText('Saved.');
  await page.reload();
  await expect(field).toHaveValue(latest);
  await expect(form.getByRole('button', { name: 'Publish' })).toHaveCount(0);
  await noSideScroll(page, 'the saved private recap');
});

test('A host can reopen a table older than six newer ones', async ({ page }) => {
  await signIn(page, 'ana');
  await page.route('**/api/me/tables', async route => {
    if (route.request().method() !== 'GET') return route.fallback();
    const response = await route.fetch();
    const body = await response.json();
    const first = body.tables.find((table: { id: string }) => table.id === 'fh-event');
    expect(first).toBeDefined();
    const newer = Array.from({ length: 7 }, (_, i) => ({ ...first, id: 'new-' + i, title: 'Table' + 'X'.repeat(50) + i }));
    await route.fulfill({ response, json: { ...body, tables: [...newer, first] } });
  });
  await page.goto('/account/host');
  const history = page.getByRole('region', { name: 'Your tables' }).getByRole('list');
  await expect(history.getByRole('link')).toHaveCount(8);
  expect(await history.evaluate(list => list.scrollHeight > list.clientHeight && list.scrollWidth <= list.clientWidth)).toBe(true);
  await history.getByRole('link').last().click();
  await expect(page).toHaveURL(/\/account\/host\/fh-event/);
});

test('An unfinished table returns to the missing choice and the seat choices work by keyboard', async ({ page }) => {
  await signIn(page, 'ana');
  await page.goto('/account/host');
  const make = page.getByRole('button', { name: 'Make the table', exact: true });
  await expect(make).toBeVisible();
  await expect(page.getByRole('main')).toHaveCount(1);
  for (const part of ['day', 'time']) {
    await make.click();
    const button = page.getByTestId(`table-card-${part}`);
    await expect(button).toBeFocused();
    await expect(button).toBeInViewport({ ratio: 1 });
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    if (part === 'day') await page.locator('input[name=date]').fill(day(7));
  }
  const choices = page.getByRole('radiogroup', { name: 'Seat options' }).getByRole('radio');
  // A returning host starts on their last table's rule. Set a known starting
  // point for the arrow-key check even if another walkthrough picked Open.
  await expect(choices.and(page.getByRole('radio', { checked: true }))).toHaveCount(1);
  await choices.first().click();
  await expect(choices.first()).toBeChecked();
  await choices.first().focus();
  await page.keyboard.press('ArrowDown');
  await expect(choices.nth(1)).toBeFocused();
  await expect(choices.nth(1)).toBeChecked();
  await page.keyboard.press('ArrowLeft');
  await expect(choices.first()).toBeChecked();
  await page.keyboard.press('ArrowUp');
  await expect(choices.last()).toBeFocused();
  await expect(choices.last()).toBeChecked();
  await noSideScroll(page, 'the table card');
});

for (const who of ['ana', 'jun'] as const) {
  test(`W2 ${who}: the host from "I would like to host" to credit earned`, async ({ page }, info) => {
    test.setTimeout(480_000);
    const w: Walk = { page, info, who, size: info.project.name, ids: new Set() };
    const watch = quiet(page, [/\/api\/me\/tea-credit/]);
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
    // The offline fixture names the flagship "bali". Keep its actual products
    // and validate the save against the same shop in the review Worker.
    await page.route('**/api/s/teajia-bali/products', route => route.continue({
      url: new URL('/api/s/bali/products', route.request().url()).href,
    }));
    const session = await signIn(page, who);
    const owner = await login(page, 'owner');
    owner.account = BALI;
    const isAna = who === 'ana';

    // The owner's part, before the host starts. An open door is the owner's to give (host_reach, set by
    // Adrian alone), so give it and say so. Without it neither fixture host is offered the open door (W2-4).
    if (isAna) {
      const me = await call(page, session, '/api/auth/me');
      const id = me.body.id ?? me.body.user?.id ?? me.body.sub;
      const reach = await call(page, owner, `/api/platform/users/${id}/host-reach`, { method: 'PUT', data: { reach: 'teajia' } });
      note(w, 'setup', `owner gives ${who} reach teajia: ${reach.status}`);
    }

    // ── 1. From Home, starts a table (2) ────────────────────────────────────
    await openHome(w);
    let first = '';
    let firstSent = { door: '', seats: '' } as { door: string | null; seats: string };
    await step(w, '1', 'from Home, start a table', { clicks: 2 }, async () => {
      await w.page.getByRole('link', { name: /^Host a table/ }).filter({ has: w.page.getByRole('heading', { name: 'Host a table' }) }).click();
      await expect(w.page.getByRole('heading', { name: 'Host a table' })).toBeVisible({ timeout: 20_000 });
      note(w, 'form', `fields on the make-a-table form: ${JSON.stringify(await formFieldsAsked(w))}`);
      const choices = w.page.getByRole('radiogroup', { name: 'Seat options' }).getByRole('radio');
      await expect(choices).toHaveCount(isAna ? 3 : 1);
      const doors = await choices.evaluateAll(els => els.map(el => el.getAttribute('data-door')));
      expect(doors).toEqual(isAna ? ['request', 'link', 'open'] : ['request']);
      note(w, 'form', `doors offered: ${doors.join(', ')}`);
      firstSent = await makeTable(w, { daysAhead: 9 });
      first = await readyTableId(w);
    });

    // ── 7. Shares the table: copies the link (1) ────────────────────────────
    await step(w, '7', 'copy the link', 1, async () => {
      await w.page.getByRole('button', { name: 'Copy link' }).click();
      await expect(w.page.getByRole('button', { name: 'Copied', exact: true })).toBeVisible();
      await expect.poll(() => w.page.evaluate(() => navigator.clipboard.readText())).toBe(await w.page.getByLabel('Table link').inputValue());
    }, { history: false });

    // ── 2. Door by request (the default), a second table by link and a third open (1 each) ──
    // After a table is made the form is hidden. The only ways back to it are Back, or Home then "Host a table".
    const another = await w.page.getByRole('button', { name: /another|again|new table/i }).count()
      + await w.page.getByRole('link', { name: /another|again|new table/i }).count();
    finding(w, 'W2-2', another > 0, 'after a table is made there is no "make another" control; the form comes back only by browser Back, or Home then Host a table');
    let second = '';
    if (isAna) {
      await step(w, '2a', 'a second table, by link', 1, async () => {
        await w.page.getByRole('button', { name: 'Make another table' }).click();
        await expect(w.page.getByRole('heading', { name: 'Host a table' })).toBeVisible();
        const dayHeld = await w.page.locator('input[name="date"]').inputValue();
        const doorHeld = await w.page.getByRole('radio', { checked: true }).getAttribute('data-door');
        note(w, 'form', `after "Make another table" the day holds "${dayHeld}", the door is ${doorHeld}`);
        finding(w, 'W2-1', dayHeld === '' && doorHeld === firstSent.door && (await w.page.getByTestId('table-card-seats-number').inputValue()) === firstSent.seats, 'the second form opens with the day empty and the seats and door of the last table');
        await makeTable(w, { daysAhead: 12, door: 'link' });
        second = await readyTableId(w);
      }, { history: false });
      await step(w, '2b', 'a third table, open', 1, async () => {
        await w.page.getByRole('button', { name: 'Make another table' }).click();
        await expect(w.page.getByRole('heading', { name: 'Host a table' })).toBeVisible();
        finding(w, 'W2-1', (await w.page.getByRole('radio', { checked: true }).getAttribute('data-door')) === 'link', 'the third form opens with the door of the last table (link)');
        await makeTable(w, { daysAhead: 15, door: 'open' });
      }, { history: false });
    } else {
      note(w, 'jun', 'jun is offered only the request door, so no table by link and none open');
    }

    // ── 4. Teas to pour: a shop tea, one of her own, one by name only (2 each) ──
    await openTable(w, first, 'teas');
    const ownTea = `Own chest tea ${RUN}`;
    // Ana\u2019s Tea Chest is her personal stock account (the fixture holds \u201cAna\u2019s chest oolong, test\u201d), so only Jun adds one to the Tea Chest page.
    const added = isAna ? { status: 0, body: 'fixture' } : await call(page, session, '/api/me/cellar', { method: 'POST', data: { name: ownTea, type: 'Oolong', grams: 50, costAmount: 10, costCurrency: 'USD' } });
    note(w, 'setup', `${who}'s chest tea ${ownTea}: ${added.status} ${JSON.stringify(added.body).slice(0, 120)}`);
    await step(w, '4a', 'add one of the shop’s teas', { clicks: 2 }, async () => {
      await w.page.getByRole('button', { name: 'Add a tea', exact: true }).click();
      await w.page.getByRole('searchbox', { name: 'Search teas' }).fill('white');
      const match = w.page.getByTestId('tea-pick-row').getByRole('button', { name: /^Add .*old tree white/i });
      await expect(match).toBeVisible({ timeout: 15_000 });
      await match.click();
      await expect(w.page.locator('[data-host-tea]')).toHaveCount(1);
    });
    await step(w, '4b', 'add one of her own', { clicks: 2 }, async () => {
      await w.page.getByRole('searchbox', { name: 'Search teas' }).fill(isAna ? 'chest oolong' : 'Own chest');
      const match = w.page.getByTestId('tea-pick-row').filter({ hasText: 'Your Tea Chest' }).getByRole('button', { name: /^Add / }).first();
      const found = await match.waitFor({ state: 'visible', timeout: 8_000 }).then(() => true, () => false);
      if (isAna) expect.soft(found, 'ana\u2019s chest tea is offered').toBe(true); else note(w, 'jun', `a first-time host has no Tea Chest stock to pour from: found=${found}`);
      if (found) await match.click(); else await w.page.getByRole('button', { name: /as written/ }).click();
      await expect(w.page.locator('[data-host-tea]')).toHaveCount(2);
    });
    await step(w, '4c', 'add one by name only', { clicks: 2 }, async () => {
      await w.page.getByRole('searchbox', { name: 'Search teas' }).fill('Jasmine pearls from my neighbour');
      await w.page.getByRole('button', { name: /as written/ }).click();
      await expect(w.page.locator('[data-host-tea]')).toHaveCount(3);
      await w.page.getByRole('dialog', { name: 'Teas for the table' }).getByRole('button', { name: 'Done' }).click();
    });

    // ── 5. The way to the house, three photographs through the shared editor (per photograph 2) ──
    await step(w, '5a', 'open the way in', 1, async () => {
      await partTab(w, 'The way in');
      await expect(w.page.getByRole('heading', { name: 'The way in', level: 2 })).toBeVisible();
      // No photograph goes up without the editor: the page has no visible file input.
      await expect(w.page.locator('input[type=file]:visible')).toHaveCount(0);
    });
    for (const n of [1, 2, 3]) {
      await step(w, `5-photo-${n}`, `step ${n} of the way with a photograph`, 2, async () => {
        await addWayStep(w, n, ['The blue gate after the warung.', 'Shoes off at the step.', 'Through the garden, left at the frangipani.'][n - 1]);
      }, { history: false });
    }
    await step(w, '5b', 'save the way and keep the place', { clicks: 2 }, async () => {
      await w.page.getByLabel('Address').fill('Jalan Raya Ubud 12');
      await w.page.getByRole('button', { name: 'Save the way in' }).click();
      await expect(w.page.getByText('Saved.')).toBeVisible();
      await w.page.getByLabel('Place name').fill('Ubud house');
      await w.page.getByRole('button', { name: 'Keep this for next time' }).click();
      await expect(w.page.getByText('Kept as Ubud house for next time.')).toBeVisible();
    });

    // ── 3. The place on the next table without typing it again (1); named as her table in Your Table ──
    if (isAna && second) {
      await openTable(w, second, 'way');
      await step(w, '3a', 'use the place on the next table', 1, async () => {
        await w.page.getByRole('button', { name: 'Use the way to Ubud house' }).click();
        await expect(w.page.getByLabel('Step 1', { exact: true })).toHaveValue('The blue gate after the warung.');
        const address = await w.page.getByLabel('Address').inputValue();
        finding(w, 'W2-6', address === 'Jalan Raya Ubud 12', 'using the kept way copies the steps but not the place’s address');
        // W2-4, fixed: the tap is the host's yes, so the way is saved with it.
        await expect(w.page.getByText('Using the way to Ubud house for this table.')).toBeVisible();
      });
    }
    await w.page.goto('/account/host');
    await step(w, '3b', 'name the place as her table in Your Table', { clicks: 2 }, async () => {
      const add = w.page.getByRole('button', { name: 'Add your tea space' }).or(w.page.getByRole('button', { name: 'Choose another place' }));
      await add.first().click();
      await w.page.getByTestId('your-table-choose').getByRole('radio', { name: 'Ubud house' }).check();
      const area = w.page.getByTestId('your-table-choose').getByLabel('The area people see');
      note(w, 'form', `area people see, before typing: "${await area.inputValue()}"`);
      await area.fill('Ubud, near the market');
      await w.page.getByRole('button', { name: 'Make this my tea space' }).click();
      await expect(w.page.getByTestId('tea-space').filter({ hasText: 'Ubud house' })).toBeVisible();
    });

    // ── 6. A request, the waiting list, a freed seat (1 each from the table's page) ──
    // Fresh tables for this run (the host makes them through the same route as the form), and guests ask
    // through the public door, so a second run on the same rig meets the same starting state.
    let requestTable = '';
    let linkTable = '';
    if (isAna) {
      const made = async (door: string, seats: number, offset: number) => (await call(page, session, '/api/me/tables', { method: 'POST', data: { date: day(offset), time: '10:00', timezone: 'Asia/Makassar', seats, door } }));
      const r1 = await made('request', 2, 20);
      const r2 = await made('link', 5, 21);
      requestTable = r1.body.id ?? r1.body.table?.id;
      linkTable = r2.body.id ?? r2.body.table?.id;
      note(w, 'setup', `request table ${r1.status} ${requestTable}; link table ${r2.status} ${linkTable}`);
      const slugOf = async (id: string) => (await call(page, session, `/api/me/tables/${id}`)).body.table.slug;
      let phone = 100;
      const rsvp = async (slug: string, name: string, contact: boolean) => {
        const data: Record<string, unknown> = { full_name: `${name} ${RUN}`, seat_key: `${RUN}-${name}-${w.size}`.replace(/\s/g, '-') };
        if (contact) Object.assign(data, { contact_method: 'whatsapp', phone_number: `+62812000${phone++}${w.size.length}` });
        const r = await call(page, null, `/api/events/${slug}/rsvp`, { method: 'POST', data });
        note(w, 'setup', `${name}: ${r.status} ${r.body.status ?? JSON.stringify(r.body).slice(0, 80)}`);
      };
      const requestSlug = await slugOf(requestTable);
      for (const name of ['Asks One', 'Asks Two']) await rsvp(requestSlug, name, true);
      const linkSlug = await slugOf(linkTable);
      for (const name of ['Seat One', 'Seat Two', 'Seat Three']) await rsvp(linkSlug, name, false);

      await openTable(w, requestTable);
      await step(w, '6a', 'see a request and confirm it', 1, async () => {
        await expect(w.page.getByText(`Asks One ${RUN}`)).toBeVisible();
        await w.page.getByRole('button', { name: `Yes to Asks One ${RUN}` }).click();
        await expect(w.page.locator('[data-host-group="coming"]').getByText(`Asks One ${RUN}`)).toBeVisible();
      });
      // The second yes and two later askers, through the API: the table is full, so the later ones wait.
      const detail = (await call(page, session, `/api/me/tables/${requestTable}`)).body;
      const two = detail.guests.find((x: any) => x.full_name === `Asks Two ${RUN}`);
      note(w, 'setup', `yes to Asks Two: ${(await call(page, session, `/api/me/tables/${requestTable}/guests/${two.id}/yes`, { method: 'PUT' })).status}`);
      for (const name of ['Asks Three', 'Asks Four']) await rsvp(requestSlug, name, true);
      await openTable(w, requestTable);
      await step(w, '6b', 'see the waiting list', 0, async () => {
        const waiting = await w.page.locator('[data-host-group="waiting"]').innerText();
        note(w, 'waiting-group', waiting.replace(/\s+/g, ' '));
        await expect(w.page.locator('[data-host-group="waiting"]')).toContainText('Waiting for a seat to open');
      });
      await step(w, '6c', 'give back a seat', { clicks: 2 }, async () => {
        await w.page.getByRole('button', { name: `Release the seat of Asks One ${RUN}` }).click();
        await w.page.getByRole('button', { name: `Yes, release the seat of Asks One ${RUN}` }).click();
        await expect(w.page.getByRole('button', { name: `Yes to Asks Three ${RUN}` })).toBeVisible({ timeout: 15_000 });
      });
      await step(w, '6d', 'say yes to the one who waited longest, now asking again', 1, async () => {
        await w.page.getByRole('button', { name: `Yes to Asks Three ${RUN}` }).click();
        await expect(w.page.locator('[data-host-group="coming"]').getByText(`Asks Three ${RUN}`)).toBeVisible({ timeout: 15_000 });
      });
    }

    // ── 8. After the session ───────────────────────────────────────────────
    if (isAna) {
      await openTable(w, 'fh-event');
      await step(w, '8a', 'open After', 1, async () => {
        await partTab(w, 'After');
        await expect(w.page.getByRole('heading', { name: 'After', level: 2 })).toBeVisible();
      });
      note(w, 'after-text', (await w.page.locator('[data-host-page="table"]').innerText()).replace(/\s+/g, ' ').slice(0, 1500));
      // The fixture already records Rui as present. Verify that taking them off
      // and restoring them changes who can receive a thank-you link.
      await step(w, '8b', 'mark who came and copy the thank-you', { clicks: 5 }, async () => {
        const attended = w.page.getByRole('checkbox', { name: 'Rui Guest' });
        const copy = w.page.getByRole('button', { name: 'Copy their thank-you link for Rui Guest' });
        const save = w.page.getByRole('button', { name: 'Save who came' });
        await expect(attended).toBeChecked();
        await attended.uncheck();
        await save.click();
        await expect(w.page.locator('[data-host-who-came]').getByRole('status')).toHaveText('Saved.');
        await expect(copy).toHaveCount(0);
        await attended.check();
        await save.click();
        await copy.click();
        await expect(w.page.getByText(/Copied\. Send it only to Rui Guest/)).toBeVisible();
      });
      await step(w, '8c', 'review the guest book', 0, async () => {
        await expect(w.page.getByRole('region', { name: 'Guest Book contributions' })).toBeVisible();
        await expect(w.page.getByRole('region', { name: 'Your guest book' })).toContainText('Rui Guest');
      });
      // This invitation is private. Its recap is written here and can be
      // read by guests who came. Publishing it to the Tea Table would be wrong.
      const recap = w.page.locator('form[data-host-recap]');
      const words = `The green tea stayed sweet. ${RUN}`;
      await step(w, '8d', 'write a private recap on the table', { clicks: 1, fields: 1 }, async () => {
        await recap.getByLabel('The recap').fill(words);
        await recap.getByRole('button', { name: 'Save', exact: true }).click();
        await expect(recap.getByRole('status')).toHaveText('Saved.');
        await expect(recap.getByRole('button', { name: 'Publish' })).toHaveCount(0);
      });
      await step(w, '8e', 'return to the saved recap without opening Manage', 1, async () => {
        await openTable(w, 'fh-event');
        await partTab(w, 'After');
        await expect(recap.getByLabel('The recap')).toHaveValue(words);
        await expect(recap.getByRole('link', { name: 'See the recap' })).toHaveCount(0);
      });
    }

    // ── 9. A circle and a series, and an earlier guest asked back (2) ───────
    await w.page.goto('/account/host');
    await step(w, '9a', 'make a circle', 2, async () => {
      await w.page.getByRole('button', { name: 'Make a circle or series' }).click();
      await w.page.getByTestId('host-circle-new').getByPlaceholder('Thursday tea').fill(`Thursday tea ${RUN}`);
      await w.page.getByRole('button', { name: 'Make it' }).click();
      await expect(w.page.getByRole('article', { name: `Thursday tea ${RUN}` })).toBeVisible();
    });
    await step(w, '9b', 'make a series', 3, async () => {
      await w.page.getByRole('button', { name: 'Make a circle or series' }).click();
      const form = w.page.getByTestId('host-circle-new');
      await form.getByPlaceholder('Thursday tea').fill(`Spring series ${RUN}`);
      await form.getByLabel(/A series: several sessions/).check();
      await w.page.getByRole('button', { name: 'Make it' }).click();
      await expect(w.page.getByRole('article', { name: `Spring series ${RUN}` })).toBeVisible();
    });
    if (isAna) {
      await step(w, '9c', 'put two tables in the circle', 4, async () => {
        const circle = w.page.getByRole('article', { name: `Thursday tea ${RUN}` });
        for (const id of [requestTable, linkTable]) {
          await circle.getByLabel('Put a table in').selectOption(id);
          await circle.getByRole('button', { name: 'Put it in' }).click();
          await expect(circle.locator('li')).not.toHaveCount(0);
        }
      });
      await openTable(w, linkTable);
      await step(w, '9d', 'ask an earlier guest back', 2, async () => {
        const ask = w.page.getByRole('button', { name: 'Ask to this table' }).first();
        await expect(ask).toBeVisible({ timeout: 15_000 });
        await ask.click();
        await expect(w.page.getByText(/has a seat\./)).toBeVisible();
      });
    }

    // ── 10. Credit after the owner fills a guest's order, and asks to use it (2) ──
    if (isAna) {
      const paid = await call(page, owner, '/api/invoices/l5-guest-order/payments', { method: 'POST', data: { amount: 50, request_id: `w2-pay-${RUN}-${w.size}` } });
      const filled = await call(page, owner, '/api/rpc/ship-invoice', { method: 'POST', data: { invoice_id: 'l5-guest-order' } });
      note(w, 'setup', `owner records the payment ${paid.status} and ships the order ${filled.status}`);
      await w.page.goto('/');
      await step(w, '10a', 'from Home, to the credit page', 2, async () => {
        await openYourTable(w);
        await w.page.getByRole('region', { name: 'Tea credit' }).getByRole('link').click();
        await expect(w.page.getByRole('heading', { name: 'Tea credit', level: 1 })).toBeVisible({ timeout: 20_000 });
      });
      await step(w, '10b', 'ask to use it on an open order', 1, async () => {
        const row = w.page.getByRole('region', { name: 'Use it on an order' }).locator('li').first();
        await expect(row).toBeVisible({ timeout: 15_000 });
        await row.getByRole('button', { name: 'Use my tea credit' }).click();
        await expect(w.page.getByRole('region', { name: 'Credit you asked to use' })).toContainText('Waiting for the shop');
      });
    }

    // ── 11. An assistant key: made, seen once, disconnected (2) ─────────────
    // The page to make a table offers no assistant unasked (Adrian, 2026-12-15); its address opens the form.
    await w.page.goto('/account/host?assistant=new');
    await step(w, '11a', 'make an assistant key', 1, async () => {
      // W6-7: "Name it" opens as "My assistant", so the common case types nothing.
      await expect(w.page.getByLabel('Name it')).toHaveValue('My assistant');
      await w.page.getByRole('button', { name: 'Make the key' }).click();
      await expect(w.page.getByTestId('host-assistant-secret-value')).toBeVisible();
    }, { history: false });
    await step(w, '11b', 'see it once, then done', 1, async () => {
      await w.page.getByRole('button', { name: 'Done', exact: true }).click();
      await expect(w.page.getByTestId('host-assistant-secret-value')).toHaveCount(0);
    });
    await step(w, '11x', 'a second key: press Back and Forward while its secret shows', 2, async () => {
      await w.page.getByRole('button', { name: 'Connect an assistant' }).click();
      await w.page.getByLabel('Name it').fill(`Second ${RUN}`);
      await w.page.getByRole('button', { name: 'Make the key' }).click();
      await expect(w.page.getByTestId('host-assistant-secret-value')).toBeVisible();
      await w.page.goBack();
      await w.page.goForward();
      await w.page.waitForTimeout(800);
      const still = await w.page.getByTestId('host-assistant-secret-value').count();
      if (still > 0) note(w, 'history', '11x: the key shown once is still on the screen after Back and Forward');
      finding(w, 'W2-10', still > 0, 'Back then Forward on the screen that shows the key once leaves a blank "Name it" form: the key that was made is gone and cannot be shown again');
      await w.page.getByRole('button', { name: 'Done', exact: true }).click();
      await expect(w.page.getByTestId('host-assistant-secret-value')).toHaveCount(0);
    }, { history: false });
    await step(w, '11c', 'disconnect it', 2, async () => {
      for (const name of [`Second ${RUN}`, 'My assistant']) {
        const row = w.page.getByRole('listitem', { name, exact: true });
        await row.getByRole('button', { name: 'Disconnect' }).click();
        await row.getByTestId('host-assistant-disconnect').getByRole('button', { name: 'Disconnect' }).click();
        await expect(row).toHaveCount(0);
      }
    });

    // Owners who can manage sessions open the session. A first-time
    // host without that room opens the same table on its own hosting page.
    await w.page.goto('/');
    await step(w, '12a', 'open a coming table from Your Table', 2, async () => {
      await openYourTable(w);
      const table = w.page.getByRole('region', { name: 'Coming up' })
        .locator('a[href^="/account/host/"], a[href^="/admin/events/"]').first();
      await expect(table, 'W2-9 a coming table opens from Your Table').toBeVisible();
      const destination = await table.getAttribute('href');
      expect(destination).toBeTruthy();
      await table.click();
      await expect(w.page).toHaveURL(new URL(destination!, w.page.url()).href);
    });
    await w.page.goto('/account/host');
    await step(w, '12b', 'return to the first table from the host’s list', 1, async () => {
      await w.page.getByRole('region', { name: 'Your tables' }).locator(`a[href="/account/host/${first}"]`).click();
      await expect(w.page.getByRole('group', { name: 'Parts of the table' })).toBeVisible();
    });

    watch.check(`${who} walk`);
    expect([...w.ids], 'Outstanding host findings').toEqual([]);
  });
}
