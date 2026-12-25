/**
 * Playbook journeys "host-a-table" and "sit-at-a-table", walked together: a
 * first-time host and a newcomer guest, each on their own phone, share one
 * table from its card to the thank-you. Everyone is made up.
 *
 * Start the practice shop as buy-from-invoice.mjs says, then walk, with the
 * browser's clock in the table's own time zone:
 *   TZ=Asia/Makassar REVIEW_SITE=http://localhost:7940 REVIEW_API=http://127.0.0.1:8940 node tests/playbook/host-and-guest.mjs
 */
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { seed } from './buy-from-invoice.seed.mjs';
import { API, SITE, q, sql, startWalk } from './walk.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const OUT = process.env.PLAYBOOK_OUT ?? join(root, 'test-results/playbook');
const GUEST = { name: 'Lena Okafor', email: 'lena@sandbox.test', phone: '812 0000 0142' };
const PHOTO = join(root, 'public/photos/host/table.webp');

await seed(); // the two shop teas, as the shop lists them
// A new member each time, so the host always meets the page for someone who has never hosted.
const HOST = `jun${Date.now()}`;
sql(`INSERT INTO users (id, email, name, password_hash, role, username, email_verified_at, first_name_shown)
    SELECT '${HOST}', '${HOST}@sandbox.test', 'Jun', password_hash, 'user', '${HOST}', datetime('now'), 1 FROM users WHERE username = 'jun';
  UPDATE users SET email = id || '@earlier.sandbox.test' WHERE email = '${GUEST.email}';
  DELETE FROM verification_challenges WHERE contact_normalized = '${GUEST.email}';`);

const session = await (await fetch(`${API}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identifier: HOST, password: 'jun' }) })).json();
process.env.PLAYBOOK_OUT = join(OUT, 'host-a-table');
const hosting = await startWalk('host-a-table');
process.env.PLAYBOOK_OUT = join(OUT, 'sit-at-a-table');
const sitting = await startWalk('sit-at-a-table');
const host = await hosting.person({ token: session.token, account: session.active_account_id ?? '' });
const guest = await sitting.person();
await host.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: SITE });
// The practice shop is called "bali"; the site asks for it by its live name.
for (const page of [host, guest]) {
  await page.route('**/api/s/teajia-bali/products', route => route.continue({ url: `${API}/api/s/bali/products` }));
}
const stop = async (page, why) => { await page.screenshot({ path: join(OUT, 'stopped.png') }); console.error(page.url()); console.error((await page.locator('body').innerText()).slice(0, 1500)); throw why; };
const openLine = async key => {
  const line = host.locator(`[data-host-moment="${key}"]`);
  await line.waitFor();
  if (await line.getAttribute('aria-expanded') !== 'true') await line.click();
  return line;
};
const day = new Date(Date.now() + 9 * 86_400_000).toISOString().slice(0, 10);

let current = host;
try {
  // ── Host 1. The card, before anything is written on it.
  await host.goto(`${SITE}/account/host`);
  const begin = host.getByRole('button', { name: /set your table/i }).or(host.getByRole('link', { name: /set your table/i }));
  await begin.first().waitFor();
  await hosting.shoot(host, 'first-look', { begin }, { hold: 2000 });
  await begin.first().click();
  await host.getByTestId('table-card').waitFor();
  await hosting.shoot(host, 'open-card', {
    name: host.getByLabel('Name', { exact: true }), day: host.getByTestId('table-card-day'), days: host.getByRole('button', { name: /31/ }),
  });

  // ── Host 2. Written.
  // A first-time host finds the calendar already open.
  if (!(await host.locator('input[name=date]').count())) await host.getByTestId('table-card-day').click();
  await host.locator('input[name=date]').fill(day);
  if (!(await host.locator('input[name=time]').count())) await host.getByTestId('table-card-time').click();
  await host.locator('input[name=time]').fill('16:00');
  await host.getByLabel('Name', { exact: true }).fill('An afternoon of old trees');
  await host.getByLabel('Area', { exact: true }).fill('Ubud');
  const seats = host.getByTestId('table-card-seats-number');
  await seats.fill('4'); await seats.press('Enter');
  await hosting.shoot(host, 'write-card', {
    name: host.getByLabel('Name', { exact: true }), day: host.getByTestId('table-card-day'), hour: host.getByTestId('table-card-time'),
  });
  await hosting.shoot(host, 'choose-seats', {
    seats, door: host.getByRole('radio', { name: 'I say yes to each guest' }).locator('xpath=ancestor-or-self::*[self::label or self::button or @role="radio"][1]'), make: host.getByRole('button', { name: 'Make the table' }),
  }, { scrollTo: seats });

  // ── Host 3. The link.
  await host.getByRole('button', { name: 'Make the table' }).click();
  await host.getByRole('heading', { name: 'The table is set.' }).waitFor();
  const link = await host.getByLabel('Table link').inputValue();
  const id = decodeURIComponent((await host.getByRole('link', { name: 'Open the table’s page' }).getAttribute('href')).split('/').pop());
  await hosting.shoot(host, 'send-link', {
    whatsapp: host.getByText('Send on WhatsApp'), copy: host.getByRole('button', { name: 'Copy link' }), page: host.getByRole('link', { name: 'Open the table’s page' }),
  });

  // ── Guest 1. The invitation, no account.
  current = guest;
  const invitation = SITE + new URL(link).pathname;
  await guest.goto(invitation);
  await guest.getByTestId('session-host').waitFor();
  await sitting.shoot(guest, 'open-invitation', { host: guest.getByTestId('session-host'), area: guest.getByTestId('session-area') });

  // ── Guest 2. Asking for a seat.
  const ask = guest.getByTestId('pass-ask');
  await ask.getByLabel('Your name').fill(GUEST.name);
  await ask.getByLabel('Country', { exact: true }).selectOption('ID');
  await ask.getByLabel('WhatsApp number').fill(GUEST.phone);
  const request = ask.getByRole('button', { name: /Request my seat/ }).last();
  await sitting.shoot(guest, 'ask-seat', { name: ask.getByLabel('Your name'), phone: ask.getByLabel('WhatsApp number'), ask: request }, { scrollTo: ask.getByLabel('Your name') });
  await request.click();
  await guest.getByTestId('my-seat').waitFor();
  await sitting.shoot(guest, 'seat-asked', { state: guest.getByTestId('my-seat'), pass: guest.getByRole('link', { name: 'Open your pass' }) }, { scrollTo: guest.getByTestId('my-seat') });

  // ── Host 4. Yes to a guest.
  current = host;
  await host.goto(`${SITE}/account/host/${encodeURIComponent(id)}`);
  await openLine('asked');
  const yes = host.getByRole('button', { name: `Yes to ${GUEST.name}` });
  await yes.waitFor();
  await hosting.shoot(host, 'say-yes', { who: host.locator('[data-host-group="waiting"]').getByText(GUEST.name), yes }, { scrollTo: host.locator('[data-host-moment="asked"]') });
  await yes.click();
  // Nobody else is asking, so who is coming opens by itself, with the good news ready to send.
  const seated = host.locator('[data-host-group="coming"]').locator('[data-host-guest]').filter({ hasText: GUEST.name });
  const message = seated.getByRole('link', { name: 'Message in WhatsApp' });
  const written = async words => {
    const text = new URL(await message.getAttribute('href')).searchParams.get('text');
    if (text !== `${words} ${link}`) throw new Error(`WhatsApp opens with "${text}"`);
  };
  await message.waitFor();
  await written('You have a seat. Open the invitation again to see it.');

  // ── Host 5. The teas.
  await openLine('teas');
  await host.getByRole('button', { name: 'Add a tea', exact: true }).click();
  const search = host.getByRole('searchbox', { name: 'Search teas' });
  for (const [words, name] of [['jilong', /^Add .*Jilong Kan/i], ['liu bao', /^Add .*Organic Liu Bao Grade 5/i]]) {
    await search.fill(words);
    const add = host.getByTestId('tea-pick-row').getByRole('button', { name });
    await add.first().waitFor();
    if (words === 'jilong') await hosting.shoot(host, 'choose-teas', { search, add: add.first(), done: host.getByRole('dialog', { name: 'Teas for the table' }).getByRole('button', { name: 'Done' }) });
    await add.first().click();
  }
  await host.locator('[data-host-tea]').nth(1).waitFor();
  await host.getByRole('dialog', { name: 'Teas for the table' }).getByRole('button', { name: 'Done' }).click();

  // ── Host 6. The way in.
  await openLine('way');
  await host.getByRole('button', { name: 'Add a step' }).click();
  await host.getByLabel('Step 1', { exact: true }).fill('The blue gate, then through the garden.');
  await host.getByLabel('Address').fill('Practice Lane 12, Ubud');
  await hosting.shoot(host, 'way-in', { who: host.getByText('Shown only to guests you have said yes to', { exact: false }), address: host.getByLabel('Address'), save: host.getByRole('button', { name: 'Save the way in' }) }, { scrollTo: host.getByText('Shown only to guests you have said yes to', { exact: false }) });
  await host.getByRole('button', { name: 'Save the way in' }).click();
  await host.getByText('Saved.').first().waitFor();
  await host.goto(`${SITE}/account/host/${encodeURIComponent(id)}`);
  await host.locator('[data-host-lines]').waitFor();
  await openLine('coming');
  await written('You have a seat. Open the invitation again to see the way in.');
  await hosting.shoot(host, 'tell-guest', { who: seated.getByText(GUEST.name), message }, { scrollTo: host.locator('[data-host-moment="coming"]') });
  await hosting.shoot(host, 'table-ready', { lines: host.locator('[data-host-lines]') }, { scrollTo: host.locator('[data-host-lines]') });

  // Someone else holding the invitation, with no seat, must not see where it is.
  const stranger = await sitting.person();
  await stranger.goto(invitation);
  await stranger.getByTestId('session-host').waitFor();
  await stranger.waitForTimeout(1500);
  const seen = await stranger.locator('body').innerText();
  if (/Practice Lane|blue gate/.test(seen)) throw new Error('The invitation gives the address away');
  console.log('checked: the invitation keeps the address back');

  // ── Guest 3. The pass.
  current = guest;
  await guest.goto(invitation);
  await guest.getByRole('link', { name: 'Open your pass' }).click();
  await guest.getByRole('heading', { name: 'The way in' }).waitFor();
  await sitting.shoot(guest, 'open-pass', { confirmed: guest.getByText(/Your seat is confirmed/i) });
  await sitting.shoot(guest, 'find-way', { address: guest.getByText('Practice Lane 12, Ubud'), way: guest.locator('[data-way-line]'), teas: guest.getByText('Tea menu') }, { scrollTo: guest.getByRole('heading', { name: 'The way in' }) });
  const pass = guest.url();

  // The table happens. Nothing is sent while people sit; here its day is simply moved back.
  const past = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10);
  sql(`UPDATE events SET event_date = replace(event_date, substr(event_date, 1, 10), '${past}'), event_end_date = NULL WHERE id = ${q(id)};`);

  // ── Host 7. Who came.
  current = host;
  await host.goto(`${SITE}/account/host/${encodeURIComponent(id)}`);
  await openLine('came');
  const save = host.getByRole('button', { name: 'Save who came' });
  await save.waitFor();
  await hosting.shoot(host, 'who-came', { who: host.getByRole('checkbox', { name: GUEST.name }).locator('xpath=..'), other: host.getByPlaceholder('Someone else came'), save }, { scrollTo: host.locator('[data-host-moment="came"]') });
  await save.click();
  await host.locator('[data-host-who-came]').getByRole('status').waitFor();

  // ── Host 8. The words.
  await openLine('words');
  const recap = host.locator('form[data-host-recap]');
  await recap.getByLabel('The words').fill('Thank you for coming. The rain started with the second tea, and nobody moved.');
  await hosting.shoot(host, 'leave-words', { words: recap.getByLabel('The words'), save: recap.getByRole('button', { name: 'Save', exact: true }) }, { scrollTo: host.locator('[data-host-moment="words"]') });
  await recap.getByRole('button', { name: 'Save', exact: true }).click();
  await recap.getByRole('status').waitFor();

  // ── Host 9. A photograph.
  await openLine('photos');
  const chooser = host.waitForEvent('filechooser');
  await host.locator('.htp-photo-add').click();
  await (await chooser).setFiles(PHOTO);
  await host.getByRole('dialog').getByRole('button', { name: /^Use photo/ }).click();
  await host.getByRole('button', { name: 'Remove photograph 1' }).waitFor();
  await hosting.shoot(host, 'add-photograph', { photo: host.getByRole('img', { name: 'Photograph 1' }), add: host.locator('.htp-photo-add') }, { scrollTo: host.locator('[data-host-moment="photos"]') });

  // ── Host 10. The thank-you.
  await openLine('thanks');
  const open = host.getByRole('button', { name: 'Open the link' });
  await open.waitFor();
  await hosting.shoot(host, 'read-it-over', { read: host.getByRole('button', { name: 'See it as they will' }), open }, { scrollTo: host.locator('[data-host-moment="thanks"]') });
  await open.click();
  const thanksLink = host.getByLabel('Thank-you link');
  await thanksLink.waitFor();
  await hosting.shoot(host, 'send-thanks', { link: thanksLink, close: host.getByRole('button', { name: 'Close the link' }) }, { scrollTo: host.locator('[data-host-moment="thanks"]') });
  const thanks = SITE + new URL(await thanksLink.inputValue()).pathname;

  // ── Guest 4. The thank-you.
  current = guest;
  await guest.goto(thanks);
  await guest.getByTestId('table-thanks').waitFor();
  await sitting.shoot(guest, 'open-thanks', { words: guest.getByText('The rain started with the second tea', { exact: false })  }, { hold: 2000 });

  // ── Guest 5. A tea.
  const tea = guest.getByTestId('thanks-tea-open');
  const keep = tea.getByRole('button', { name: 'Keep for later' });
  await sitting.shoot(guest, 'like-tea', { amounts: tea.getByText('50g', { exact: true }).locator('xpath=..'), take: tea.getByRole('button', { name: 'Take some home' }), keep }, { scrollTo: tea.getByRole('heading') });
  await keep.click();

  // ── Guest 6. Come again.
  const again = guest.getByRole('button', { name: 'Yes, I’d like to come again' });
  await sitting.shoot(guest, 'come-again', { again, photos: guest.getByText('Add them to the evening').locator('xpath=ancestor::button[1]') }, { scrollTo: again });
  await again.click();
  const form = guest.getByTestId('thanks-again');
  await form.getByLabel('Your name').fill(GUEST.name);
  await form.getByLabel('Country', { exact: true }).selectOption('ID');
  await form.getByLabel('Your WhatsApp').last().fill(GUEST.phone);
  const tell = form.getByRole('button', { name: 'Yes, tell Jun' });
  await sitting.shoot(guest, 'tell-host', { name: form.getByLabel('Your name'), phone: form.getByLabel('Your WhatsApp').last(), tell }, { scrollTo: form });
  await tell.click();
  await form.getByText('Jun knows', { exact: false }).waitFor();

  // ── Guest 7. The account.
  const account = guest.getByTestId('thanks-account');
  const email = account.getByRole('link', { name: 'Create an account with email' });
  await sitting.shoot(guest, 'make-account', { google: account.getByText('Continue with Google'), email, have: account.getByRole('link', { name: 'I have an account' }) }, { scrollTo: account });
  await email.click();
  await guest.locator('#signin-identifier').fill(GUEST.email);
  await sitting.shoot(guest, 'email-code', { email: guest.locator('#signin-identifier'), code: guest.getByRole('button', { name: 'Email me a code' }) });
  const [answer] = await Promise.all([
    guest.waitForResponse(response => response.url().includes('/api/verify/request')),
    guest.getByRole('button', { name: 'Email me a code' }).click(),
  ]);
  const { code } = await answer.json();
  await guest.locator('#signin-code').fill(code);
  await guest.getByRole('button', { name: 'Sign in', exact: true }).click();
  await guest.getByRole('link', { name: 'Your tables' }).waitFor();
  await sitting.shoot(guest, 'evening-kept', { tables: guest.getByRole('link', { name: 'Your tables' }) }, { scrollTo: guest.getByTestId('thanks-account') });
  await guest.getByRole('link', { name: 'Your tables' }).click();
  await guest.getByText('An afternoon of old trees').first().waitFor();
  await sitting.shoot(guest, 'your-tables', { evening: guest.getByText('An afternoon of old trees') });

  // ── Host 11. Who would like to come again.
  current = host;
  await host.goto(`${SITE}/account/host/${encodeURIComponent(id)}`);
  await openLine('thanks');
  await host.getByText('Would like to come again').waitFor();
  await hosting.shoot(host, 'come-again-list', { who: host.getByText('Would like to come again').locator('xpath=..'), again: host.getByText('Same table again') }, { scrollTo: host.locator('[data-host-moment="thanks"]') });
} catch (error) {
  await stop(current, error);
} finally {
  await hosting.finish(); await sitting.finish();
}
