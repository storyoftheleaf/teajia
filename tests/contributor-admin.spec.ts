import { expect, test, type Page } from './fixtures';

const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
const token = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({
  sub: 'owner-1', email: 'owner@example.test', role: 'owner', active_account_id: 'acct-bali',
  memberships: [{ account_id: 'acct-bali', account_name: 'Teajia Bali', role: 'owner', bundles: ['publish'] }],
  exp: Math.floor(Date.now() / 1000) + 86_400,
})}.signature`;

const fixture = {
  id: 'publishing-fixture', account_id: 'acct-bali', display_name: 'Publishing Fixture', role: 'Writer',
  beginnings: 'Synthetic origin text used only to verify the publishing path.',
  now_text: 'Testing the current-practice field.', now_updated_at: '2026-07-13T09:45:00Z', inspirations: 'Testing inspirations.',
  closing: 'Synthetic fixture closing.', links: [{ platform: 'website', value: 'https://example.com/', qr_image_url: null }],
  face_of_account_id: null, is_published: 1, created_at: '2026-07-12T00:00:00Z', updated_at: '2026-07-12T00:00:00Z',
};

async function install(page: Page, initialRows: any[] = [fixture]) {
  const requests: string[] = [];
  const contributorWrites: Array<{ method: string; path: string }> = [];
  let rows = initialRows;
  let listFailures = 0;
  let publishFailures = 0;
  await page.addInitScript(jwt => {
    localStorage.setItem('teajia_token', jwt);
    localStorage.setItem('teajia-storage', JSON.stringify({ version: 2, state: { activeAccountId: 'acct-bali', activeUserId: 'owner-1', memberships: [{ account_id: 'acct-bali', account_name: 'Teajia Bali', role: 'owner', bundles: ['publish'] }] } }));
  }, token);
  await page.route('**/api/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const body = request.postData() || '';
    requests.push(body);
    if (path === '/api/admin/articles') return route.fulfill({ json: { articles: [] } });
    if (path === '/api/customers') return route.fulfill({ json: [{ id: 'contact-1', name: 'Fixture Contact', account_id: 'acct-bali' }] });
    if (path === '/api/admin/contributors' && request.method() === 'GET') {
      if (listFailures > 0) { listFailures -= 1; return route.fulfill({ status: 500, json: { error: 'fixture failure' } }); }
      return route.fulfill({ json: { contributors: rows } });
    }
    if (path === '/api/admin/contributors' && request.method() === 'POST') {
      contributorWrites.push({ method: request.method(), path });
      const data = JSON.parse(body); rows = [...rows, { ...fixture, ...data, account_id: 'acct-bali', is_published: 0 }];
      return route.fulfill({ status: 201, json: { contributor: rows.at(-1) } });
    }
    const match = path.match(/^\/api\/admin\/contributors\/([^/]+)$/);
    if (match && request.method() === 'GET') return route.fulfill({ json: { contributor: rows.find(row => row.id === match[1]) } });
    if (match && request.method() === 'PUT') {
      contributorWrites.push({ method: request.method(), path });
      const data = JSON.parse(body); rows = rows.map(row => row.id === match[1] ? { ...row, ...data } : row);
      return route.fulfill({ json: { contributor: rows.find(row => row.id === match[1]) } });
    }
    if (/\/contact$/.test(path)) return route.fulfill({ json: { success: true } });
    if (/\/publish$/.test(path)) {
      if (publishFailures > 0) { publishFailures -= 1; return route.fulfill({ status: 500, json: { error: 'publish failed' } }); }
      rows = rows.map(row => path.includes(row.id) ? { ...row, is_published: 1 } : row);
      return route.fulfill({ json: { contributor: rows.find(row => path.includes(row.id)) } });
    }
    if (/\/unpublish$/.test(path)) {
      rows = rows.map(row => path.includes(row.id) ? { ...row, is_published: 0 } : row);
      return route.fulfill({ json: { contributor: rows.find(row => path.includes(row.id)) } });
    }
    return route.fulfill({ json: {} });
  });
  return {
    requests,
    contributorWrites,
    failNextList: () => { listFailures += 1; },
    failNextPublish: () => { publishFailures += 1; },
  };
}

test('a slow contributor list exposes a named status until the rows arrive', async ({ page }) => {
  await install(page);
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/admin/contributors', async route => {
    await pending;
    await route.fallback();
  });

  const loading = page.getByRole('status', { name: 'Loading contributors' });
  try {
    await page.goto('/admin/contributors');
    await expect(loading).toBeVisible();
  } finally {
    release();
  }
  await expect(page.getByText('Publishing Fixture')).toBeVisible();
  await expect(loading).toHaveCount(0);
});

for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  test(`contributor administration works at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const network = await install(page);
    await page.goto('/admin/contributors');
    await expect(page).toHaveURL(/\/admin\/contributors$/);
    await expect(page.getByText('Publishing Fixture')).toBeVisible();

    await page.getByRole('button', { name: 'Edit Publishing Fixture' }).click();
    await expect(page.getByRole('dialog', { name: 'Edit contributor' })).toBeVisible();
    await expect(page.getByLabel('How did tea begin for you?')).toHaveValue(fixture.beginnings);
    await page.getByTestId('row-words').click();
    await page.getByLabel('A last line for your page').fill('Updated synthetic closing.');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByRole('dialog', { name: 'Edit contributor' })).toHaveCount(0);
    // Fields the editor no longer asks for are sent back exactly as they were.
    expect(network.requests.some(body => body.includes('2026-07-13T09:45:00Z'))).toBe(true);
    await page.getByRole('button', { name: 'Edit Publishing Fixture' }).click();
    await page.getByTestId('row-behind').click();
    await page.getByRole('button', { name: 'Unpublish', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Edit contributor' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Edit Publishing Fixture' }).getByText('Draft')).toBeVisible();

    await page.getByRole('button', { name: 'Create contributor' }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2)).toBe(true);
    await page.getByLabel('Page address').fill('new-fixture');
    await page.getByLabel('Your name').fill('New Fixture');
    await page.getByRole('button', { name: 'Publish contributor' }).click();
    await expect(page.getByText('Write how tea began for you before the page can go live.')).toBeVisible();
    // Publishing without it opens the part that is missing.
    await page.getByLabel('How did tea begin for you?').fill('Synthetic beginnings for the publishing test.');
    await page.getByRole('button', { name: 'Publish contributor' }).click();
    // Once created the panel is renamed Edit contributor while it saves, so wait for any dialog to close.
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText('New Fixture')).toBeVisible();

    expect(network.requests.every(body => !body.includes('Barry'))).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2)).toBe(true);
  });
}

test('list error can retry into the empty state', async ({ page }) => {
  const network = await install(page);
  network.failNextList();
  await page.goto('/admin/contributors');
  await expect(page.getByText('Could not load contributors.')).toBeVisible();
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(page.getByText('Publishing Fixture')).toBeVisible();
});

test('empty state offers contributor creation', async ({ page }) => {
  await install(page, []);
  await page.goto('/admin/contributors');
  await expect(page.getByText('No hosts yet.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Create contributor' }).last()).toBeVisible();
});

/*
 * Host status is no longer settable while creating a contributor. It moved
 * from a single face_of_account_id field to a flag on a per-account
 * association, and that section only appears once the contributor exists, so
 * the create-then-mark-host flow this test walks has no equivalent. The rule
 * it was really guarding, that the editor respects whichever account is active
 * right now, is covered directly by canEditContributorAssociation in
 * ContributorEditorPanel.test.tsx. Re-enable this against the association
 * editor if that flow is ever worth an end-to-end pass.
 */
test('uses the reactive active account for host association after an account switch', async ({ page }) => {
  test.skip(true, 'Create-time host assignment was replaced by per-account associations; rule covered by unit tests');
  await install(page, []);
  await page.goto('/admin/contributors');
  await expect(page.getByText('No hosts yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Create contributor' }).last().click();
  await page.evaluate(async () => {
    const { useAppStore } = await import('/src/lib/store.ts');
    useAppStore.getState().setMemberships([
      ...useAppStore.getState().memberships,
      { account_id: 'acct-jakarta', account_name: 'Teajia Jakarta', role: 'owner', bundles: ['publish'] },
    ]);
    useAppStore.getState().setActiveAccountId('acct-jakarta');
  });
  // Host status is no longer a single face_of_account_id on the contributor.
  // It is a flag on a per-account association, and the editor now strips the
  // legacy field from the create payload on purpose, so the old assertion
  // could not pass however the panel behaved. What the test is actually about
  // survives: after switching accounts the editor must offer the NEW active
  // account, and marking it host must be what gets saved.
  const jakarta = page.getByText('Teajia Jakarta').first();
  await expect(jakarta).toBeVisible();
  await page.getByLabel('Page address').fill('jakarta-host');
  await page.getByLabel('Your name').fill('Jakarta Host');
  await page.getByRole('checkbox', { name: 'Host profile' }).last().check();
  const accountsPut = page.waitForRequest(request =>
    /\/api\/admin\/contributors\/[^/]+\/accounts$/.test(new URL(request.url()).pathname)
    && request.method() === 'PUT');
  await page.getByRole('button', { name: 'Save changes' }).click();
  const saved = (await accountsPut).postDataJSON().accounts as Array<{ account_id: string; is_host: boolean }>;
  expect(saved.find(account => account.is_host)?.account_id).toBe('acct-jakarta');
});

test('publish-bundle staff cannot open contributor administration', async ({ page }) => {
  const staffToken = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({
    sub: 'staff-1', email: 'staff@example.test', role: 'staff', active_account_id: 'acct-bali',
    memberships: [{ account_id: 'acct-bali', account_name: 'Teajia Bali', role: 'staff', bundles: ['publish'] }],
    exp: Math.floor(Date.now() / 1000) + 86_400,
  })}.signature`;
  await page.addInitScript(jwt => {
    localStorage.setItem('teajia_token', jwt);
    localStorage.setItem('teajia-storage', JSON.stringify({ version: 2, state: { activeAccountId: 'acct-bali', memberships: [{ account_id: 'acct-bali', account_name: 'Teajia Bali', role: 'staff', bundles: ['publish'] }] } }));
  }, staffToken);
  await page.route('**/api/**', route => route.fulfill({ json: [] }));
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/admin/magazine');
  const screens = page.getByRole('navigation', { name: 'Publish screens' });
  await expect(screens.getByRole('link', { name: 'Guest notes' })).toBeVisible();
  await expect(screens.getByRole('link', { name: 'Hosts' })).toHaveCount(0);
  await page.goto('/admin/contributors');
  await expect(page.getByText('Access restricted')).toBeVisible();
});

test('retries a partially failed create as an update', async ({ page }) => {
  const network = await install(page, []);
  network.failNextPublish();
  await page.goto('/admin/contributors');
  await page.getByRole('button', { name: 'Create contributor' }).last().click();
  await page.getByLabel('Page address').fill('resumable-writer');
  await page.getByLabel('Your name').fill('Resumable Writer');
  await page.getByTestId('row-words').click();
  await page.getByLabel('How did tea begin for you?').fill('Fixture beginnings.');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Publish contributor' }).click();
  await expect(page.getByRole('alert')).toContainText('publish failed');
  await page.getByRole('button', { name: 'Publish contributor' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(network.contributorWrites).toEqual([
    { method: 'POST', path: '/api/admin/contributors' },
    { method: 'PUT', path: '/api/admin/contributors/resumable-writer' },
  ]);
});

test('dialog traps focus, closes on Escape, and restores focus to its trigger', async ({ page }) => {
  await install(page);
  await page.goto('/admin/contributors');
  const trigger = page.getByRole('button', { name: 'Edit Publishing Fixture' });
  await trigger.focus();
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Edit contributor' });
  await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(dialog.getByRole('button', { name: 'Save changes' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test('an unpublished profile can be deleted for good, after a second, explicit yes', async ({ page }) => {
  await install(page, [{ ...fixture, id: 'placeholder-writer', display_name: 'Placeholder Writer', is_published: 0 }]);
  const deletes: string[] = [];
  page.on('request', request => { if (request.method() === 'DELETE') deletes.push(new URL(request.url()).pathname); });
  await page.goto('/admin/contributors');
  await page.getByRole('button', { name: 'Edit Placeholder Writer' }).click();
  const dialog = page.getByRole('dialog', { name: 'Edit contributor' });
  await dialog.getByTestId('row-behind').click();
  await dialog.getByRole('button', { name: 'Delete this profile' }).click();
  await expect(dialog.getByText(/Delete Placeholder Writer for good\?/)).toBeVisible();
  // Keep it is the escape, on the left; nothing is sent.
  await dialog.getByRole('button', { name: 'Keep it' }).click();
  expect(deletes).toEqual([]);
  await dialog.getByRole('button', { name: 'Delete this profile' }).click();
  await dialog.getByRole('button', { name: 'Delete for good' }).click();
  await expect(dialog).toHaveCount(0);
  expect(deletes).toEqual(['/api/admin/contributors/placeholder-writer']);
});

test('a published profile offers no delete, only the instruction to unpublish first', async ({ page }) => {
  await install(page);
  await page.goto('/admin/contributors');
  await page.getByRole('button', { name: 'Edit Publishing Fixture' }).click();
  const dialog = page.getByRole('dialog', { name: 'Edit contributor' });
  await dialog.getByTestId('row-behind').click();
  await expect(dialog.getByText('Unpublish it first. A published page can only be taken down, not deleted.')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Delete this profile' })).toHaveCount(0);
});
