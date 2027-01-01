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
    test.setTimeout(120_000);
    page.on('pageerror', error => console.log('PAGEERROR', error.stack));
    page.on('console', message => { if (message.type() === 'error' && !/404/.test(message.text())) console.log('CONSOLE', message.text().slice(0, 900)); });
    await openPhoneShop(page, { theme });
    await page.goto('/account');
    await page.getByTestId('ledger-starts').waitFor();
    await page.getByText('Yugi Gray').waitFor();
    await shoot(page, `${theme}-table`);
    await page.setViewportSize({ width: 320, height: 700 });
    await shoot(page, `${theme}-table-320`);
    await page.setViewportSize({ width: IPHONE.width, height: IPHONE.height });
    const plain = () => page.addStyleTag({ content: '.nav-plate{background:var(--tea-bg)!important}' });
    await plain();
    await shoot(page, `${theme}-table-plain`);
    await page.goto('/admin/activity?tab=orders&qi=1');
    await page.getByTestId('tea-pick-row').first().waitFor();
    await shoot(page, `${theme}-invoice`);
    for (const row of [0, 1, 2]) await page.getByTestId('tea-pick-row').nth(row).getByRole('button', { name: /add/i }).first().click();
    await shoot(page, `${theme}-invoice-one`);
    const style = await plain();
    await shoot(page, `${theme}-invoice-plain`);
    await style.evaluate(node => (node as Element).remove());
    await page.getByTestId('invoice-review').click();
    await shoot(page, `${theme}-invoice-review`);
  });
}
