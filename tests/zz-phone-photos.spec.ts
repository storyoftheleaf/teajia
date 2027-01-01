// TEMPORARY, removed before this pull request is marked ready: prints phone
// pictures of the two screens, with invented data, into this run's log.
import { test, type Page } from './fixtures';
import { IPHONE, openPhoneShop } from './helpers/phoneShop';

test.use({ deviceScaleFactor: 2, isMobile: true, hasTouch: true });
test.describe.configure({ retries: 0 });

async function shoot(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1500);
  await page.evaluate(({ top }) => {
    if (document.getElementById('fake-clock')) return;
    const dark = !document.documentElement.classList.contains('light');
    const clock = document.createElement('div');
    clock.id = 'fake-clock';
    clock.style.cssText = `position:fixed;inset:0 0 auto;height:${top}px;z-index:9999;pointer-events:none;display:flex;justify-content:space-between;align-items:center;padding:10px 34px 0;font:600 17px -apple-system,Inter,Arial,sans-serif;color:${dark ? '#fff' : '#000'}`;
    clock.innerHTML = '<span>9:41</span><span style="font-size:13px">5G &#9646;&#9646;&#9646;</span>';
    document.body.append(clock);
  }, { top: IPHONE.top });
  const data = (await page.screenshot({ type: 'jpeg', quality: 82 })).toString('base64');
  const parts = data.match(/.{1,6000}/g)!;
  parts.forEach((part, index) => console.log(`SHOT|${name}|${index + 1}|${parts.length}|${part}`));
}

for (const theme of ['dark', 'light'] as const) {
  test(`photos ${theme}`, async ({ page }, info) => {
    test.skip(info.project.name !== 'Mobile Chrome');
    test.setTimeout(150_000);
    page.on('pageerror', error => console.log('PAGEERROR', error.stack));
    await openPhoneShop(page, { theme });
    const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
    const people = ['Peggy Quigley', 'Jeggory Pym', 'Yugi Gray', 'Tully Goodgrove'];
    await page.route('**/api/admin/inquiries*', route => route.fulfill({ json: { inquiries: people.slice(0, 2).map((name, i) => ({
      id: `q${i}`, account_id: 'acct-bali', name, email: `guest${i}@example.com`, phone: null, total_usd: 64 + i * 31, currency: 'USD', message: null,
      source: 'shop', ref_number: `TJ-10${i}`, status: 'new', created_at: ago(i + 1), items: [{ name: 'Mountain oolong', quantityGrams: 50, category: 'tea' }] })) } }));
    await page.route('**/api/invoices?**', route => route.fulfill({ json: people.map((customer_name, i) => ({
      id: `o${i}`, invoice_number: `INV-0000${i + 1}`, customer_name, status: i < 2 ? 'Pending' : 'Filled', created_at: ago(i + 1), total_amount: 42 + i * 17, total_usd: 42 + i * 17, currency: 'USD', items: [] })) }));
    await page.route('**/api/admin/pending-attendees', route => route.fulfill({ json: [] }));
    await page.route('**/api/admin/events', route => route.fulfill({ json: [
      { id: 'e1', slug: 'e1', title: 'Old trees by the river', event_date: new Date(Date.now() + 5 * 86_400_000).toISOString(), status: 'active', max_seats: 8 },
      { id: 'e2', slug: 'e2', title: 'First spring pour', event_date: new Date(Date.now() + 12 * 86_400_000).toISOString(), status: 'active', max_seats: 6 } ] }));
    await page.route(/\/api\/sessions(\?|$)/, route => route.fulfill({ json: { sessions: [] } }));
    await page.route(/\/api\/customers(\?|$)/, route => route.fulfill({ json: people.map((name, i) => ({ id: `c${i}`, name, tags: [], type: 'customer', total_spent: 42 + i * 17, order_count: i + 1, created_at: ago(40) })) }));
    for (const width of theme === 'dark' ? [IPHONE.width, 320] : [IPHONE.width]) {
      await page.setViewportSize({ width, height: IPHONE.height });
      for (const [name, path] of [['table', '/account'], ['sales', '/admin/activity'], ['orders', '/admin/activity?tab=orders'], ['stock', '/admin/stock'], ['sessions', '/admin/events'], ['people', '/admin/people']]) {
        await page.goto(path);
        await page.waitForTimeout(1500);
        await shoot(page, `${theme}-${name}-${width}`);
      }
    }
    await page.setViewportSize({ width: IPHONE.width, height: IPHONE.height });
    await page.goto('/admin/activity?tab=orders&qi=1');
    await page.getByTestId('tea-pick-row').first().waitFor();
    for (const row of [0, 1, 2]) await page.getByTestId('tea-pick-row').nth(row).getByRole('button', { name: /add/i }).first().click();
    await shoot(page, `${theme}-invoice-393`);
    if (theme === 'dark') {
      await page.goto('/account');
      await page.getByTestId('ledger-starts').waitFor();
      await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
      await shoot(page, 'dark-table-foot');
    }
  });
}
