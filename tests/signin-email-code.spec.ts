import { test, expect } from './fixtures';

const jwt = [
  btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' })),
  btoa(JSON.stringify({
    sub: 'member-1', email: 'member@example.com', name: 'Member', role: 'customer',
    active_account_id: 'account-1',
    memberships: [{ account_id: 'account-1', account_name: 'Tea House', role: 'member' }],
  })),
  'signature',
].join('.');

test('password is the default non-Google sign-in path and email code remains available', async ({ page }) => {
  const requests: Record<string, unknown>[] = [];
  await page.route('**/api/verify/request', async route => {
    requests.push(JSON.parse(route.request().postData() || '{}'));
    await route.fulfill({ status: 202, contentType: 'application/json', body: JSON.stringify({ accepted: true }) });
  });
  await page.route('**/api/verify/confirm', async route => {
    expect(JSON.parse(route.request().postData() || '{}')).toEqual({
      contact: 'member@example.com', code: '123456', purpose: 'signin',
    });
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ token: jwt }) });
  });

  await page.goto('/signin?returnTo=/read');
  await expect(page.getByRole('link', { name: 'Continue with Google' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Password' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Use email code instead' })).toBeVisible();
  await page.getByRole('button', { name: 'Use email code instead' }).click();
  await page.getByLabel('Email address').fill('member@example.com');
  await page.getByRole('button', { name: 'Email me a code' }).click();

  expect(requests).toEqual([{ contact: 'member@example.com', method: 'email', purpose: 'signin', password_first: true }]);
  await page.getByLabel('Verification code').fill('123456');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();

  await expect(page).toHaveURL('/read');
  expect(await page.evaluate(() => localStorage.getItem('teajia_token'))).toBe(jwt);
  expect(await page.evaluate(async () => {
    const { useAppStore } = await import('/src/lib/store.ts');
    const state = useAppStore.getState();
    return { authUser: state.authUser, memberships: state.memberships, activeAccountId: state.activeAccountId };
  })).toMatchObject({
    authUser: { email: 'member@example.com', name: 'Member', role: 'customer' },
    memberships: [{ account_id: 'account-1', account_name: 'Tea House', role: 'member' }],
    activeAccountId: 'account-1',
  });
});

test('a code sign-in opened straight from a link lands in the site, and the email can be corrected', async ({ page }) => {
  const requested: string[] = [];
  await page.route('**/api/verify/request', async route => {
    requested.push(JSON.parse(route.request().postData() || '{}').contact);
    await route.fulfill({ status: 202, contentType: 'application/json', body: JSON.stringify({ success: true }) });
  });
  await page.route('**/api/verify/confirm', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ token: jwt }),
  }));

  // The first entry in the tab: there is no in-app page to go back to.
  await page.goto('/signin');
  await page.getByRole('button', { name: 'Use email code instead' }).click();
  await page.getByLabel('Email address').fill('membr@example.com');
  await page.getByRole('button', { name: 'Email me a code' }).click();
  await expect(page.getByLabel('Verification code')).toBeVisible();

  // A typo spotted after sending: typing in the box starts over.
  await page.getByLabel('Email address').fill('member@example.com');
  await expect(page.getByLabel('Verification code')).toHaveCount(0);
  await page.getByRole('button', { name: 'Email me a code' }).click();
  await page.getByRole('button', { name: 'Send a new code' }).click();
  await expect.poll(() => requested).toEqual(['membr@example.com', 'member@example.com', 'member@example.com']);

  await page.getByLabel('Verification code').fill('123456');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL('/account');
});

test('delivery failure keeps email editable and exposes retry', async ({ page }) => {
  let attempts = 0;
  await page.route('**/api/verify/request', async route => {
    attempts += 1;
    await route.fulfill({
      status: attempts === 1 ? 503 : 202,
      contentType: 'application/json',
      body: JSON.stringify(attempts === 1
        ? { error: 'We could not send the code.', retryable: true }
        : { accepted: true }),
    });
  });

  await page.goto('/signin');
  await page.getByRole('button', { name: 'Use email code instead' }).click();
  await page.getByLabel('Email address').fill('member@example.com');
  await page.getByRole('button', { name: 'Email me a code' }).click();
  await expect(page.getByRole('alert')).toHaveText('We could not send the code.');
  await expect(page.getByLabel('Email address')).toBeEditable();
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByLabel('Verification code')).toBeVisible();
  expect(attempts).toBe(2);
});

test('email codes that are not switched on say so and name the ways in that work', async ({ page }) => {
  await page.route('**/api/verify/request', route => route.fulfill({
    status: 503,
    contentType: 'application/json',
    body: JSON.stringify({ error: 'Email codes are not switched on yet, so no code was sent.', code: 'email_not_configured', retryable: false }),
  }));

  await page.goto('/signin');
  await page.getByRole('button', { name: 'Use email code instead' }).click();
  await page.getByLabel('Email address').fill('member@example.com');
  await page.getByRole('button', { name: 'Email me a code' }).click();
  await expect(page.getByRole('alert')).toHaveText(
    'Email codes are not switched on yet, so no code was sent. Sign in with your password or Google instead.',
  );
  await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
  await expect(page.getByLabel('Verification code')).toHaveCount(0);
});

test('a password sign-in sends what is in the boxes, once', async ({ page }) => {
  const bodies: Record<string, unknown>[] = [];
  await page.route('**/api/auth/login', async route => {
    bodies.push(JSON.parse(route.request().postData() || '{}'));
    await new Promise(resolve => setTimeout(resolve, 300));
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ token: jwt }) });
  });

  await page.goto('/signin?returnTo=/read');
  await page.getByLabel('Email or Username').fill('member@example.com');
  await page.getByRole('textbox', { name: 'Password' }).fill('right password');
  // Two submits in the same instant, before React has re-rendered the button
  // as disabled: what a double press or a password manager's own submit does.
  await page.evaluate(() => {
    const form = document.getElementById('signin-password')!.closest('form')!;
    form.requestSubmit();
    form.requestSubmit();
  });

  await expect(page).toHaveURL('/read');
  expect(bodies).toEqual([{ identifier: 'member@example.com', password: 'right password' }]);
});

test('permanent delivery failure hides retry and confirmation failure keeps the code editable', async ({ page }) => {
  let requestAttempts = 0;
  await page.route('**/api/verify/request', async route => {
    requestAttempts += 1;
    await route.fulfill({
      status: requestAttempts === 1 ? 400 : 202,
      contentType: 'application/json',
      body: JSON.stringify(requestAttempts === 1
        ? { error: 'This email cannot receive a code.', retryable: false }
        : { accepted: true }),
    });
  });
  await page.route('**/api/verify/confirm', route => route.fulfill({
    status: 401,
    contentType: 'application/json',
    body: JSON.stringify({ error: 'Invalid or expired verification code' }),
  }));

  await page.goto('/signin');
  await page.getByRole('button', { name: 'Use email code instead' }).click();
  await page.getByLabel('Email address').fill('member@example.com');
  await page.getByRole('button', { name: 'Email me a code' }).click();
  await expect(page.getByRole('alert')).toHaveText('This email cannot receive a code.');
  await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Email me a code' }).click();
  await page.getByLabel('Verification code').fill('123456');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Invalid or expired verification code');
  await expect(page.getByLabel('Verification code')).toBeEditable();
  await expect(page.getByLabel('Verification code')).toHaveValue('123456');
});

test('the journey email and all six code boxes fit a short phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.route('**/api/verify/request', route => route.fulfill({ status: 202, json: { accepted: true } }));
  await page.route('**/api/verify/confirm', route => route.fulfill({ status: 400, json: { error: 'Try a fresh code' } }));
  await page.goto('/journey');
  const dialog = page.getByRole('dialog', { name: 'Verify identity' });
  await dialog.getByLabel('Email address').fill('person-with-a-long-address@example.invalid');
  await dialog.getByRole('button', { name: 'Send code' }).click();
  const digits = dialog.getByRole('textbox', { name: /Code digit/ });
  await expect(digits).toHaveCount(6);
  await expect(dialog.getByText(/Enter your email/)).toHaveCount(0);
  await expect.poll(() => digits.evaluateAll(boxes => boxes.every(box => {
    const r = box.getBoundingClientRect();
    return r.left >= 0 && r.right <= innerWidth && r.width >= 44;
  }))).toBe(true);
  await page.setViewportSize({ width: 568, height: 320 });
  await expect(dialog.getByRole('button', { name: 'Close' })).toBeInViewport({ ratio: 1 });
  for (const [index, digit] of [...'123456'].entries()) await digits.nth(index).fill(digit);
  await expect(digits.first()).toHaveAttribute('aria-invalid', 'true');
  await dialog.getByRole('button', { name: 'Change' }).click();
  await expect(dialog.getByLabel('Email address')).toHaveValue('person-with-a-long-address@example.invalid');
  await dialog.getByLabel('Email address').fill('corrected@example.invalid');
  await dialog.getByRole('button', { name: 'Send code' }).click();
  await expect(digits).toHaveCount(6);
  await expect(digits.first()).not.toHaveAttribute('aria-invalid');
  expect(await digits.evaluateAll(inputs => inputs.map(el => (el as HTMLInputElement).value))).toEqual(Array(6).fill(''));
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toHaveCount(0);
});

test('event verification defaults to email and sends the event purpose', async ({ page }) => {
  let requestBody: Record<string, unknown> | undefined;
  let confirmBody: Record<string, unknown> | undefined;
  let journeyUrl = '';
  await page.route('**/api/verify/request', async route => {
    requestBody = JSON.parse(route.request().postData() || '{}');
    await route.fulfill({ status: 202, contentType: 'application/json', body: JSON.stringify({ accepted: true }) });
  });
  await page.route('**/api/verify/confirm', async route => {
    confirmBody = JSON.parse(route.request().postData() || '{}');
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ customer: { email: 'guest@example.com' }, attendances: [{ magic_token: 'event-token' }] }),
    });
  });
  await page.route('**/api/journey/**', async route => {
    journeyUrl = route.request().url();
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        customer: { id: 'customer-1', name: 'Guest' },
        sessions_attended: 1,
        total_teas: 2,
        tea_type_map: {},
        favorites: [], impressions: [], milestones: [], seals: [],
      }),
    });
  });

  await page.goto('/journey');
  await expect(page.getByRole('dialog').getByLabel('Email address')).toBeEditable();
  await page.getByLabel('Email address').fill('guest@example.com');
  const sendCode = page.getByRole('button', { name: 'Send code' });
  await sendCode.scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => {
    const action = [...document.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Send code')?.getBoundingClientRect();
    const navElement = document.querySelector('[data-testid="bottom-tab-bar"]');
    const nav = navElement?.getBoundingClientRect();
    const navVisible = navElement && getComputedStyle(navElement).display !== 'none' && nav && nav.height > 0;
    return Boolean(action) && (!navVisible || action!.bottom <= nav!.top);
  })).toBe(true);
  await sendCode.click();

  expect(requestBody).toEqual({ contact: 'guest@example.com', method: 'email', purpose: 'event' });
  await expect(page.getByText('Code sent to guest@example.com.')).toBeVisible();
  for (let digit = 1; digit <= 6; digit += 1) {
    await page.getByLabel(`Code digit ${digit}`).fill(String(digit));
  }
  await expect.poll(() => confirmBody).toEqual({ contact: 'guest@example.com', code: '123456', purpose: 'event' });
  await expect(page.getByRole('heading', { name: '1 gathering' })).toBeVisible();
  expect(new URL(journeyUrl).searchParams.get('token')).toBe('event-token');
});

test('event verification with no attendance offers recovery without calling Journey', async ({ page }) => {
  let journeyRequests = 0;
  await page.route('**/api/verify/request', route => route.fulfill({
    status: 202, contentType: 'application/json', body: JSON.stringify({ accepted: true }),
  }));
  await page.route('**/api/verify/confirm', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ customer: { email: 'new@example.com' }, attendances: [] }),
  }));
  await page.route('**/api/journey/**', route => {
    journeyRequests += 1;
    return route.fulfill({ status: 500, body: '{}' });
  });

  await page.goto('/journey');
  await page.getByLabel('Email address').fill('new@example.com');
  await page.getByRole('button', { name: 'Send code' }).click();
  for (let digit = 1; digit <= 6; digit += 1) {
    await page.getByLabel(`Code digit ${digit}`).fill(String(digit));
  }

  await expect(page.getByRole('alert')).toContainText("We couldn't find an event history for this email");
  expect(journeyRequests).toBe(0);
  await page.getByRole('button', { name: 'Try another email' }).click();
  await expect(page.getByLabel('Email address')).toBeVisible();
  await expect(page.getByLabel('Email address')).toHaveValue('');
});
