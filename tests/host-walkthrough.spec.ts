/**
 * Launch 2, slice H8: the way to the house, at phone size, with mocked routes
 * (https://github.com/storyoftheleaf/teajia/blob/4eb502f99c40509176472e9fede440243d23e3ef/todo/plans/guests-and-tea-masters-launch-2-run.md, "Sol, H8").
 *
 * The host walks the way once: three steps, each photograph through the shared
 * photo editor, reordered, saved, and a saved place's way copied in. A
 * confirmed guest then steps through it, the page still shows all three steps
 * and photographs when the signal is gone, and after the session's end what
 * was kept is gone.
 *
 * "No signal" here: every API and media request fails, and the application's
 * own files come from what the first open loaded, as a phone's browser keeps
 * them. The steps and photographs must come from what the page itself kept.
 *
 * Hosting is open by default. Skip only when the test site explicitly closes it.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { BrowserContext, Page, Route } from '@playwright/test';
import { expect, test } from './fixtures';

test.skip(process.env.VITE_FEW_HOSTS_OPEN === 'false', 'The test site has hosting turned off.');
test.use({ viewport: { width: 390, height: 844 } });

const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
const token = [encode({ alg: 'HS256', typ: 'JWT' }), encode({
  sub: 'ana', email: 'ana@example.test', name: 'Ana Host', role: 'user', memberships: [],
  active_account_id: null, exp: Math.floor(Date.now() / 1000) + 3600,
}), 'signature'].join('.');
const picture = readFileSync(path.join(process.cwd(), 'public', 'icon-192.png'));
const photo = (name: string) => `https://media.teajia.co/accounts/ana-personal/venue-guide/${name}.png`;

async function noSideScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

// ── The host ──

type Way = { address: string | null; map_link: string | null; venue_guide: any; place_id: string | null };

function hostState() {
  return {
    detail: {
      table: {
        id: 't-ana', slug: 'ana-next', title: 'Ana’s next table', event_date: new Date(Date.now() + 7 * 86400000).toISOString(),
        timezone: 'Asia/Makassar', door: 'request', seats: 4, seats_taken: 1, lifecycle_status: 'published',
        requires_approval: 1, public_visibility: 'unlisted', link: 'https://teajia.test/event/ana-next',
      },
      guests: [], teas: [], doors: ['request', 'link'],
    },
    way: { address: null, map_link: null, venue_guide: null, place_id: null } as Way,
    places: [] as Array<{ id: string; name: string; address: string | null; map_link: string | null; venue_guide: any }>,
    saved: [] as any[],
    kept: [] as string[],
    replies: { save: Promise.resolve(), keep: Promise.resolve(), photo: Promise.resolve() },
    uploads: 0,
  };
}

function holdReply(state: ReturnType<typeof hostState>, action: keyof typeof state.replies) {
  let release!: () => void;
  state.replies[action] = new Promise<void>(resolve => { release = resolve; });
  return release;
}

async function openWay(page: Page, state: ReturnType<typeof hostState>) {
  await page.addInitScript(jwt => localStorage.setItem('teajia_token', jwt), token);
  await page.route('**/api/**', async route => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    const method = request.method();
    if (pathname === '/api/me/tables/t-ana' && method === 'GET') return route.fulfill({ json: state.detail });
    if (pathname === '/api/me/hosting') return route.fulfill({ json: { approved: true, account_id: 'ana-personal', doors: ['request', 'link'] } });
    if (pathname === '/api/me/tables/t-ana/way' && method === 'GET') return route.fulfill({ json: { way: state.way, places: state.places } });
    if (pathname === '/api/me/tables/t-ana/way' && method === 'PUT') {
      const body = request.postDataJSON();
      state.saved.push(body);
      state.way = { ...body, place_id: state.way.place_id };
      await state.replies.save;
      return route.fulfill({ json: { way: state.way, places: state.places } });
    }
    if (pathname === '/api/me/tables/t-ana/way/photos' && method === 'POST') {
      state.uploads += 1;
      await state.replies.photo;
      expect(request.headers()['content-type']).toContain('multipart/form-data');
      return route.fulfill({ status: 201, json: { url: photo(`up-${state.uploads}`), key: `accounts/ana-personal/venue-guide/up-${state.uploads}.png` } });
    }
    if (pathname === '/api/me/tables/t-ana/way/keep' && method === 'POST') {
      const { name } = request.postDataJSON();
      state.kept.push(name);
      const place = { id: 'p-new', name, address: state.way.address, map_link: state.way.map_link, venue_guide: state.way.venue_guide };
      state.places = [place];
      state.way.place_id = 'p-new';
      await state.replies.keep;
      return route.fulfill({ json: { place } });
    }
    return route.fulfill({ json: {} });
  });
  await page.goto('/account/host/t-ana?part=way');
  await expect(page.getByRole('heading', { name: 'The way in', level: 2 })).toBeVisible();
}

async function frameStepPhoto(page: Page, n: number) {
  // The photograph is picked, then opens in the shared photo editor; only the framed photograph is uploaded.
  await page.getByTestId(`way-step-photo-picker-${n}`).setInputFiles({ name: `step-${n}.png`, mimeType: 'image/png', buffer: picture });
  const editor = page.getByRole('dialog', { name: `Photograph for step ${n}` });
  await expect(editor).toBeVisible();
  await editor.getByRole('button', { name: 'Use photograph' }).click();
  await expect(editor).toHaveCount(0);
}

async function addStep(page: Page, n: number, line: string) {
  await page.getByRole('button', { name: 'Add a step' }).click();
  await page.getByLabel(`Step ${n}`, { exact: true }).fill(line);
  await frameStepPhoto(page, n);
  await expect(page.locator(`[data-way-step="${n}"] img`)).toHaveAttribute('src', new RegExp(`up-${n}\\.png$`));
}

test('a host adds three steps with photographs through the editor, reorders them and keeps the way', async ({ page }) => {
  const state = hostState();
  await openWay(page, state);
  await expect(page.getByText('Shown only to guests you have said yes to, until the table ends')).toBeVisible();
  // No photograph is uploaded without the editor: the page has no visible file input.
  await expect(page.locator('input[type=file]:visible')).toHaveCount(0);

  await addStep(page, 1, 'The blue gate after the warung.');
  await addStep(page, 2, 'Shoes off at the step.');
  await addStep(page, 3, 'Through the garden, left at the frangipani.');
  expect(state.uploads).toBe(3);

  await page.getByRole('button', { name: 'Move step 3 up' }).click();
  await expect(page.getByLabel('Step 2', { exact: true })).toHaveValue('Through the garden, left at the frangipani.');
  await expect(page.locator('[data-way-step="2"] img')).toHaveAttribute('src', /up-3\.png$/);

  await page.getByLabel('Where to park').fill('Scooters by the wall.');
  await page.getByLabel('What to bring or wear').fill('Something warm for the evening.');
  await page.getByLabel('A number to call if lost').fill('+62 812 0000 0009');
  await page.getByLabel('Address').fill('Jalan Raya Ubud 12');
  await page.getByLabel('Map link').fill('https://maps.example.test/?q=ubud');
  await noSideScroll(page);

  await page.getByRole('button', { name: 'Save the way in' }).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  const saved = state.saved.at(-1);
  expect(saved.venue_guide.steps.map((step: any) => step.description)).toEqual([
    'The blue gate after the warung.', 'Through the garden, left at the frangipani.', 'Shoes off at the step.',
  ]);
  expect(saved.venue_guide.steps.map((step: any) => step.image_url)).toEqual([photo('up-1'), photo('up-3'), photo('up-2')]);
  expect(saved).toMatchObject({
    address: 'Jalan Raya Ubud 12', map_link: 'https://maps.example.test/?q=ubud',
    venue_guide: { parking_notes: 'Scooters by the wall.', arrival_notes: 'Something warm for the evening.', lost_phone: '+62 812 0000 0009' },
  });

  await page.getByLabel('Place name').fill('Ubud house');
  const release = holdReply(state, 'keep');
  try {
    await page.getByRole('button', { name: 'Keep this for next time' }).click();
    await expect.poll(() => state.kept).toEqual(['Ubud house']);
    await page.getByLabel('Place name').fill('Annex');
  } finally {
    release();
  }
  await expect(page.getByText('Kept as Ubud house for next time.')).toBeVisible();
  await expect(page.getByLabel('Place name')).toHaveValue('Annex');
  await expect(page.getByRole('button', { name: 'Save the way in' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Use the way to Ubud house' })).toBeVisible();
});

const ubudWay = {
  address: 'Jalan Raya Ubud 12', map_link: 'https://maps.example.test/?q=ubud',
  venue_guide: { steps: [{ description: 'Blue gate.', image_url: photo('kept-1') }, { description: 'Garden path.', image_url: photo('kept-2') }], parking_notes: 'By the wall.' },
};
const ubudPlace = { id: 'p-ubud', name: 'Ubud house', ...ubudWay };

test('one tap saves a kept way for this table and only a new edit enables Save again', async ({ page }) => {
  const state = hostState();
  state.places = [
    { id: 'p-empty', name: 'Studio', address: 'Somewhere', map_link: null, venue_guide: null },
    ubudPlace,
  ];
  await openWay(page, state);
  // Only a place with a way to copy is offered.
  await expect(page.getByRole('button', { name: 'Use the way to Studio' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Use the way to Ubud house' }).click();
  await expect(page.getByLabel('Step 1', { exact: true })).toHaveValue('Blue gate.');
  await expect(page.getByLabel('Step 2', { exact: true })).toHaveValue('Garden path.');
  await expect(page.getByLabel('Where to park')).toHaveValue('By the wall.');
  await expect(page.getByLabel('Address')).toHaveValue('Jalan Raya Ubud 12');
  await expect(page.getByLabel('Place name')).toHaveValue('Ubud house');
  await expect(page.getByText('Using the way to Ubud house for this table.')).toBeVisible();
  const save = page.getByRole('button', { name: 'Save the way in' });
  await expect(save).toBeDisabled();
  expect(state.saved).toEqual([ubudWay]);

  await page.getByLabel('Address').fill('Jalan Raya Ubud 14');
  await expect(save).toBeEnabled();
  await save.click();
  await expect(page.getByText('Saved.')).toBeVisible();
  await expect(save).toBeDisabled();
  expect(state.saved).toEqual([ubudWay, { ...ubudWay, address: 'Jalan Raya Ubud 14' }]);
  await noSideScroll(page);
});

for (const action of ['Use the way to Ubud house', 'Save the way in', 'Keep this for next time']) {
  test(`edits while “${action}” is pending stay unsaved and can be saved afterwards`, async ({ page }) => {
    const state = hostState();
    const keeping = action === 'Keep this for next time';
    if (action === 'Use the way to Ubud house') state.places = [ubudPlace];
    else state.way = { ...ubudWay, place_id: null };
    const release = holdReply(state, keeping ? 'keep' : 'save');
    await openWay(page, state);
    const save = page.getByRole('button', { name: 'Save the way in' });
    const step = page.getByLabel('Step 1', { exact: true });
    if (!state.places.length) await page.getByLabel('Address').fill('Jalan Raya Ubud 14');
    if (keeping) await page.getByLabel('Place name').fill('Ubud house');
    try {
      await page.getByRole('button', { name: action }).click();
      await expect.poll(() => keeping ? state.kept.length : state.saved.length).toBe(1);
      expect(state.saved[0].venue_guide.steps).toEqual(ubudWay.venue_guide.steps);
      await step.fill('Use the side gate.');
      if (keeping) await page.getByLabel('Place name').clear();
    } finally {
      release();
    }
    await expect(save).toBeEnabled();
    await expect(step).toHaveValue('Use the side gate.');
    await expect(page.locator('[data-host-part="way"] [role="status"]')).toHaveCount(0);
    if (keeping) {
      expect(state.kept).toEqual(['Ubud house']);
      await expect(page.getByLabel('Place name')).toHaveValue('');
    }
    await save.click();
    await expect(page.getByText('Saved.')).toBeVisible();
    expect(state.saved).toHaveLength(2);
    expect(state.saved[1].venue_guide.steps[0]).toEqual({ description: 'Use the side gate.', image_url: photo('kept-1') });
    await expect(save).toBeDisabled();
  });
}

for (const copying of [false, true]) {
  test(`a step photograph still lands when ${copying ? 'using a saved place' : 'saving a blank step'} finishes first`, async ({ page }) => {
    const state = hostState();
    if (copying) state.places = [ubudPlace];
    const releaseSave = holdReply(state, 'save');
    const releasePhoto = holdReply(state, 'photo');
    const save = page.getByRole('button', { name: 'Save the way in' });
    await openWay(page, state);
    try {
      if (copying) {
        await page.getByRole('button', { name: 'Use the way to Ubud house' }).click();
      } else {
        await page.getByLabel('Address').fill('Jalan Raya Ubud 14');
        await page.getByRole('button', { name: 'Add a step' }).click();
        await save.click();
      }
      await expect.poll(() => state.saved.length).toBe(1);
      await frameStepPhoto(page, 1);
      await expect.poll(() => state.uploads).toBe(1);
      await expect(save).toHaveAttribute('aria-busy', 'true');
      releaseSave();
      await expect(save).toHaveAttribute('aria-busy', 'false');
      await expect(save).toBeDisabled();
      await expect(page.locator('[data-host-part="way"] [role="status"]')).toHaveCount(0);
    } finally {
      releaseSave();
      releasePhoto();
    }
    await expect(page.locator('[data-way-step="1"] img')).toHaveAttribute('src', /up-1\.png$/);
    await expect(save).toBeEnabled();
    await save.click();
    await expect(page.getByText('Saved.', { exact: true })).toBeVisible();
    expect(state.saved).toHaveLength(2);
    expect(state.saved[1].venue_guide.steps[0]).toEqual({
      description: copying ? 'Blue gate.' : '', image_url: photo('up-1'),
    });
    await page.reload();
    await expect(page.locator('[data-way-step="1"] img')).toHaveAttribute('src', /up-1\.png$/);
    await expect(save).toBeDisabled();
  });
}

test('a step with only a film can be kept as a place', async ({ page }) => {
  const state = hostState();
  state.way.venue_guide = {
    steps: [{ description: '', video_url: 'https://media.teajia.co/accounts/ana-personal/venue-guide/entry.mp4' }],
  };
  await openWay(page, state);
  await page.getByLabel('Place name').fill('Front gate');
  await page.getByRole('button', { name: 'Keep this for next time' }).click();
  await expect(page.getByText('Kept as Front gate for next time.')).toBeVisible();
  expect(state.kept).toEqual(['Front gate']);
  expect(state.saved).toEqual([]);
});

// ── The guest ──

const hour = 3600_000;

function guestAnswer(startsInMs: number) {
  return {
    attendee: {
      id: 'g-rui', full_name: 'Rui Comes', status: 'confirmed', magic_token: 'tok-rui', plus_one: 0, photo_consent: 1,
      first_visit_briefed: 1, created_at: '2026-11-25T00:00:00Z',
    },
    event: {
      id: 't-ana', slug: 'ana-next', title: 'Ana’s next table', event_date: new Date(Date.now() + startsInMs).toISOString(),
      event_end_date: null, timezone: 'Asia/Makassar', status: 'active', lifecycle_status: 'published',
      location_name: 'Ubud', address_text: 'Jalan Raya Ubud 12', map_link: 'https://maps.example.test/?q=ubud',
      venue_guide: JSON.stringify({
        steps: [
          { description: 'The blue gate after the warung.', image_url: photo('s1') },
          { description: 'Through the garden, left at the frangipani.', image_url: photo('s2') },
          { description: 'Shoes off at the step.', image_url: photo('s3') },
        ],
        parking_notes: 'Scooters by the wall.',
        lost_phone: '+62 812 0000 0009',
      }),
      venue_photos: [],
    },
    tea_menu: [],
    guest_invites: [],
  };
}

/**
 * Answers the guest page. While `signal.on`, the application's files are
 * fetched and remembered; once it is off, they come from what was remembered
 * (as a phone's browser keeps them) and every API and media request fails.
 */
async function guestPage(context: BrowserContext, answer: () => object, signal: { on: boolean }) {
  const shell = new Map<string, { status: number; headers: Record<string, string>; body: Buffer }>();
  const media: string[] = [];
  await context.route(/\/api\/media\//, async route => {
    if (!signal.on) return route.abort('internetdisconnected');
    media.push(new URL(route.request().url()).pathname);
    return route.fulfill({ status: 200, contentType: 'image/png', body: picture, headers: { 'Access-Control-Allow-Origin': '*' } });
  });
  await context.route(url => url.pathname.startsWith('/api/') && !url.pathname.startsWith('/api/media/'), async route => {
    if (!signal.on) return route.abort('internetdisconnected');
    const { pathname } = new URL(route.request().url());
    if (pathname === '/api/rsvp/tok-rui') return route.fulfill({ json: answer() });
    return route.fulfill({ json: {} });
  });
  await context.route(url => !url.pathname.startsWith('/api/') && url.hostname === 'localhost', async (route: Route) => {
    const key = route.request().url();
    if (signal.on) {
      // Leaving a page cuts its open connections, and the dev server can drop
      // the next one with them. Only that dropped connection is asked again.
      const response = await route.fetch({ maxRetries: 2 });
      const body = await response.body();
      shell.set(key, { status: response.status(), headers: response.headers(), body });
      return route.fulfill({ response, body });
    }
    const kept = shell.get(key);
    return kept ? route.fulfill(kept) : route.abort('internetdisconnected');
  });
  return media;
}

async function stepThrough(page: Page) {
  const reader = page.locator('[data-way-reader]');
  const lines = ['The blue gate after the warung.', 'Through the garden, left at the frangipani.', 'Shoes off at the step.'];
  for (let i = 0; i < lines.length; i++) {
    await expect(reader.getByText(`Step ${i + 1} of 3`)).toBeVisible();
    await expect(reader.locator('[data-way-line]')).toHaveText(lines[i]);
    const img = reader.locator(`img[data-way-photo="${i + 1}"]`);
    await expect(img).toBeVisible();
    await expect.poll(() => img.evaluate(node => (node as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    if (i < lines.length - 1) await reader.getByRole('button', { name: 'Next' }).click();
  }
  await expect(reader.getByRole('button', { name: 'Next' })).toBeDisabled();
  await reader.getByRole('button', { name: 'Back' }).click();
  await expect(reader.getByText('Step 2 of 3')).toBeVisible();
}

// Inspect both the original cache and the phone's photo store. Never open
// a missing store just to check that the invitation has been cleared.
const keptOnPhone = (page: Page) => page.evaluate(async () => {
  const records = Object.keys(localStorage).filter(key => key.startsWith('teajia.way.'));
  const names = (await caches.keys()).filter(name => name.startsWith('teajia-way:'));
  let photos = 0;
  for (const name of names) photos += (await (await caches.open(name)).keys()).length;
  if (typeof indexedDB !== 'undefined' && (await indexedDB.databases()).some(db => db.name === 'teajia-way-photos')) {
    photos += await new Promise<number>((resolve, reject) => {
      const open = indexedDB.open('teajia-way-photos');
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const count = db.transaction('photos').objectStore('photos').count();
        count.onsuccess = () => resolve(count.result);
        count.onerror = () => reject(count.error);
        db.close();
      };
    });
  }
  return { records, caches: names, photos };
});

test('a long direction and a long place name fit the active card on a narrow phone', async ({ page, context }) => {
  const answer = guestAnswer(2 * hour);
  const guide = JSON.parse(answer.event.venue_guide);
  const directions = [
    'Start from the blue gate and follow the garden path past the two shade trees. Once you reach the courtyard, look to your right for the sign at the top of the stone steps. Continue through the covered walkway until you reach the small white house, and knock on the side door.',
    `Follow the alley beside the house marked ${'WEST'.repeat(15)} and take the steps on your left.`,
  ];
  guide.steps = directions.map((description, i) => ({ description, image_url: photo('s' + (i + 1)) }));
  await guestPage(context, () => ({ ...answer, event: { ...answer.event, venue_guide: JSON.stringify(guide) } }), { on: true });
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/m/tok-rui');
  const reader = page.locator('[data-way-reader]');
  await expect(reader).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  for (const [index, line] of directions.entries()) {
    if (index) await reader.getByRole('button', { name: 'Next' }).click();
    const text = reader.locator('[data-way-line]');
    await expect(text).toHaveText(line);
    // overflow:hidden can lose the start or side of the line with no page overflow.
    const card = (await reader.boundingBox())!;
    const words = (await text.boundingBox())!;
    expect(words.y).toBeGreaterThanOrEqual(card.y);
    expect(words.y + words.height).toBeLessThanOrEqual(card.y + card.height);
    expect(await text.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(0);
    for (const name of ['Back', 'Next']) {
      const control = (await reader.getByRole('button', { name }).boundingBox())!;
      expect(control.y).toBeGreaterThanOrEqual(words.y + words.height);
      expect(control.width).toBeGreaterThanOrEqual(120);
    }
    await noSideScroll(page);
  }
});

// Files still on their way when a test ends belong to nobody.
test.afterEach(async ({ context }) => { await context.unrouteAll({ behavior: 'ignoreErrors' }); });

test('a confirmed guest steps through the way, and it still opens without signal until the session ends', async ({ page, context }) => {
  test.setTimeout(60_000);
  const signal = { on: true };
  await guestPage(context, () => guestAnswer(2 * hour), signal);
  await page.goto('/m/tok-rui');
  await expect(page.getByRole('heading', { name: 'The way in' })).toBeVisible();
  await expect(page.locator('[data-venue-guide]').getByRole('link', { name: 'Open in maps' })).toHaveAttribute('href', 'https://maps.example.test/?q=ubud');
  await stepThrough(page);
  await expect(page.getByRole('link', { name: /If you are lost/ })).toHaveAttribute('href', 'tel:+6281200000009');
  // Next and Back are large thumb targets: the large button (36px), and the
  // finger floor (--tap-min, 44px on a touch screen) through tap-target.
  const next = await page.locator('[data-way-reader]').getByRole('button', { name: 'Next' }).boundingBox();
  const tapMin = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tap-min')));
  expect(next!.height).toBeGreaterThanOrEqual(Math.max(36, tapMin));
  expect(next!.width).toBeGreaterThanOrEqual(120);
  await noSideScroll(page);
  await expect.poll(() => keptOnPhone(page)).toEqual({ records: ['teajia.way.tok-rui'], caches: [], photos: 3 });

  // The signal ends. A reload still shows all three steps and photographs.
  signal.on = false;
  await page.reload();
  await expect(page.getByText('No signal. This is the way in, kept on this phone.')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('Jalan Raya Ubud 12')).toBeVisible();
  await stepThrough(page);
  const src = await page.locator('[data-way-reader] img').getAttribute('src');
  expect(src).toMatch(/^blob:/);
  await noSideScroll(page);

  // After the session's end, opening the page removes what was kept, signal or not.
  // The phone's clock moves past the session's end (it starts in 2 hours and lasts 4).
  await page.addInitScript(later => {
    const real = Date.now.bind(Date);
    Date.now = () => real() + later;
  }, 7 * hour);
  await page.reload();
  await expect(page.getByText('No signal. This is the way in, kept on this phone.')).toHaveCount(0);
  await expect.poll(() => keptOnPhone(page)).toEqual({ records: [], caches: [], photos: 0 });
  await expect(page.locator('[data-way-reader]')).toHaveCount(0);
});

test('a guest whose seat is no longer confirmed loses the kept way at once', async ({ page, context }) => {
  const signal = { on: true };
  let answer = guestAnswer(2 * hour);
  await guestPage(context, () => answer, signal);
  await page.goto('/m/tok-rui');
  await expect(page.locator('[data-way-reader]')).toBeVisible();
  await expect.poll(async () => (await keptOnPhone(page)).photos).toBe(3);

  answer = { ...answer, attendee: { ...answer.attendee, status: 'cancelled' }, event: { ...answer.event, venue_guide: null as never, address_text: null as never, map_link: null as never } };
  await page.reload();
  await expect.poll(() => keptOnPhone(page)).toEqual({ records: [], caches: [], photos: 0 });
  signal.on = false;
  await page.reload();
  await expect(page.getByText('No signal. This is the way in, kept on this phone.')).toHaveCount(0);
});

test('a temporary interruption can be retried, and a withdrawn reservation clears the way even offline', async ({ page, context }) => {
  const signal = { on: true };
  await guestPage(context, () => guestAnswer(2 * hour), signal);
  await page.goto('/m/tok-rui');
  await expect.poll(async () => (await keptOnPhone(page)).photos).toBe(3);

  const reservation = '**/api/rsvp/tok-rui';
  await page.route(reservation, route => route.fulfill({ status: 503, json: { error: 'Unavailable' } }));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Could not open your seat' })).toBeVisible();
  await expect(page.getByText('Jalan Raya Ubud 12')).toHaveCount(0);
  expect((await keptOnPhone(page)).photos).toBe(3);
  await page.unroute(reservation);
  await page.getByRole('button', { name: 'Try again' }).click();
  await stepThrough(page);

  await page.route(reservation, route => route.fulfill({ status: 404, json: { error: 'RSVP not found' } }));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Seat not found' })).toBeVisible();
  await expect.poll(() => keptOnPhone(page)).toEqual({ records: [], caches: [], photos: 0 });
  await page.unroute(reservation);
  signal.on = false;
  await page.reload();
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('[data-kept-way]')).toHaveCount(0);
});

test('a guest who kept photographs in the earlier browser cache can still open them', async ({ page, context }) => {
  const signal = { on: true };
  await guestPage(context, () => guestAnswer(2 * hour), signal);
  await page.addInitScript(() => Object.defineProperty(window, 'indexedDB', { value: undefined }));
  await page.goto('/m/tok-rui');
  await expect.poll(() => keptOnPhone(page)).toEqual({ records: ['teajia.way.tok-rui'], caches: ['teajia-way:tok-rui'], photos: 3 });

  // The first tab has the earlier cache. The next tab has both browser APIs.
  signal.on = false;
  const other = await context.newPage();
  await other.goto('/m/tok-rui');
  await expect(other.locator('[data-kept-way]')).toBeVisible({ timeout: 15_000 });
  await stepThrough(other);
  await expect(other.locator('[data-way-reader] img')).toHaveAttribute('src', /^blob:/);
  await other.close();
});

test('removing one reservation keeps the other invitation’s offline directions on a shared phone', async ({ page, context }) => {
  const signal = { on: true };
  await guestPage(context, () => guestAnswer(2 * hour), signal);
  await page.goto('/m/tok-rui');
  await expect.poll(async () => (await keptOnPhone(page)).photos).toBe(3);
  const other = guestAnswer(2 * hour);
  other.attendee.magic_token = 'tok-lin';
  other.attendee.id = 'g-lin';
  other.event.address_text = 'Second entrance';
  await page.route('**/api/rsvp/tok-lin', route => signal.on
    ? route.fulfill({ json: other })
    : route.abort('internetdisconnected'));
  await page.goto('/m/tok-lin');
  await expect.poll(async () => (await keptOnPhone(page)).photos).toBe(6);

  await page.route('**/api/rsvp/tok-rui', route => route.fulfill({ status: 404, json: { error: 'RSVP not found' } }));
  await page.goto('/m/tok-rui');
  await expect.poll(() => keptOnPhone(page)).toEqual({ records: ['teajia.way.tok-lin'], caches: [], photos: 3 });
  signal.on = false;
  await page.goto('/m/tok-lin');
  await expect(page.locator('[data-kept-way]')).toContainText('Second entrance', { timeout: 15_000 });
  await stepThrough(page);
});

test('a confirmed cancellation retires the directions even when the next refresh loses signal', async ({ page, context }) => {
  const signal = { on: true };
  await guestPage(context, () => guestAnswer(2 * hour), signal);
  await page.goto('/m/tok-rui');
  await expect.poll(async () => (await keptOnPhone(page)).photos).toBe(3);
  await page.route('**/api/rsvp/tok-rui', route => {
    if (route.request().method() !== 'PUT') return route.abort('internetdisconnected');
    expect(route.request().postDataJSON().status).toBe('cancelled');
    signal.on = false;
    return route.fulfill({ json: { success: true, status: 'cancelled' } });
  });
  await page.getByRole('button', { name: 'Cancel my reservation' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel reservation' }).click();
  await expect(page.getByRole('heading', { name: 'Your seat is given back' })).toBeVisible();
  await expect.poll(() => keptOnPhone(page)).toEqual({ records: [], caches: [], photos: 0 });
  await page.reload();
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('[data-venue-guide]')).toHaveCount(0);
});

test('directions from an address alone still work when an open reservation loses signal', async ({ page, context }) => {
  test.setTimeout(50_000);
  const signal = { on: true };
  const answer = guestAnswer(2 * hour);
  await guestPage(context, () => ({ ...answer, event: { ...answer.event, venue_guide: null } }), signal);
  await page.goto('/m/tok-rui');
  await expect(page.locator('[data-way-line]')).toContainText('Jalan Raya Ubud 12');
  signal.on = false;
  // Let the open page refresh its seat as usual.
  await expect(page.locator('[data-kept-way] [data-way-line]')).toContainText('Jalan Raya Ubud 12', { timeout: 35_000 });
  await page.locator('[data-way-reader]').getByRole('button', { name: 'Next' }).click();
  await expect(page.locator('[data-way-line]')).toContainText('At the door');
});

test('a withdrawal while the photo store is blocked is cleaned up when storage returns', async ({ page, context }) => {
  const signal = { on: true };
  await guestPage(context, () => guestAnswer(2 * hour), signal);
  await page.goto('/m/tok-rui');
  await expect.poll(async () => (await keptOnPhone(page)).photos).toBe(3);
  await page.addInitScript(() => {
    if (location.pathname === '/m/tok-rui') Object.defineProperty(window, 'indexedDB', { value: undefined });
  });
  await page.route('**/api/rsvp/tok-rui', route => route.fulfill({ status: 404, json: { error: 'RSVP not found' } }));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Seat not found' })).toBeVisible();
  await expect.poll(async () => (await keptOnPhone(page)).records).toEqual([]);
  await page.goto('/');
  await expect.poll(() => keptOnPhone(page)).toEqual({ records: [], caches: [], photos: 0 });
});

test('returning to the invitation clears directions for a seat the host has withdrawn', async ({ page, context }) => {
  const signal = { on: true };
  await guestPage(context, () => guestAnswer(2 * hour), signal);
  await page.goto('/m/tok-rui');
  await expect.poll(async () => (await keptOnPhone(page)).photos).toBe(3);
  await page.evaluate(() => localStorage.setItem('teajia_rsvp_ana-next', 'tok-rui'));
  await page.route('**/api/events/ana-next/public*', route => route.fulfill({ json: {
    id: 't-ana', slug: 'ana-next', title: 'Ana’s next table', status: 'active',
    event_date: new Date(Date.now() + 2 * hour).toISOString(), timezone: 'UTC',
    total_capacity: 6, confirmed_count: 0, offered_count: 0, seats_remaining: 6, confirmed_names: [],
    requires_approval: 1, door: 'request', hosts: [], host: null, pouring: [],
  } }));
  await page.route('**/api/rsvp/tok-rui', route => route.fulfill({ json: { attendee: { status: 'cancelled' } } }));
  await page.goto('/event/ana-next');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('teajia_rsvp_ana-next'))).toBeNull();
  await expect.poll(() => keptOnPhone(page)).toEqual({ records: [], caches: [], photos: 0 });
});
