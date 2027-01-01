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

const ONE_BAR = `
.nav-ledge { position: relative; isolation: isolate; background: none !important; border-color: transparent !important; box-shadow: none !important; padding-inline: calc(var(--bottom-nav-side) + 14px) !important; }
.nav-storey.nav-ledge { position: fixed; }
.nav-ledge::before { content: ''; position: absolute; z-index: -1; inset: 0 var(--bottom-nav-side) var(--bottom-nav-floor); border: 1px solid var(--tea-keyline); border-radius: 26px; background: rgb(var(--tea-bg-rgb) / 0.96); box-shadow: 0 10px 30px -8px rgb(var(--tea-shadow-rgb) / 0.6); }
.nav-ledge::after { content: ''; position: absolute; z-index: -1; inset-inline: calc(var(--bottom-nav-side) + 18px); bottom: calc(var(--bottom-nav-floor) + var(--bottom-nav-h)); height: 1px; background: var(--tea-keyline); }
.bottom-nav-bar { background: none !important; border-color: transparent !important; box-shadow: none !important; backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }
.bottom-nav-bar::before, .bottom-nav-bar::after { display: none !important; }`;

for (const theme of ['dark', 'light'] as const) {
  test(`photos ${theme}`, async ({ page }, info) => {
    test.skip(info.project.name !== 'Mobile Chrome');
    test.setTimeout(120_000);
    await openPhoneShop(page, { theme });
    await page.goto('/account');
    await page.getByTestId('ledger-starts').waitFor();
    await page.getByText('Yugi Gray').waitFor();
    const style = await page.addStyleTag({ content: ONE_BAR });
    await shoot(page, `${theme}-table-onebar`);
    await page.setViewportSize({ width: 320, height: 700 });
    await shoot(page, `${theme}-table-onebar-320`);
    await page.setViewportSize({ width: IPHONE.width, height: IPHONE.height });
    await style.evaluate(node => (node as Element).remove());
    await page.evaluate(() => {
      const ledge = document.querySelector<HTMLElement>('[data-testid="ledger-starts"]')!;
      const row = ledge.firstElementChild!.cloneNode(true) as HTMLElement;
      const top = document.createElement('div');
      top.style.cssText = 'margin:0 0 20px;padding:8px 0;border-block:1px solid var(--tea-keyline)';
      top.append(row);
      document.querySelector('[data-testid="your-table-ledger"] header')!.after(top);
      ledge.remove();
    });
    await shoot(page, `${theme}-table-top`);
    await page.goto('/admin/activity?tab=orders&qi=1');
    await page.getByTestId('tea-pick-row').first().waitFor();
    for (const row of [0, 1, 2]) await page.getByTestId('tea-pick-row').nth(row).getByRole('button', { name: /add/i }).first().click();
    await page.addStyleTag({ content: ONE_BAR });
    await shoot(page, `${theme}-invoice-onebar`);
  });
}
