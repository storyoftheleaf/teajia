import { test, expect } from './fixtures';
import { tabAboveBar } from './shared/tab-clearance';

// Phones draw letters at fractions of a pixel. Chromium on the CI runner rounds
// every letter to whole pixels instead, which at 11.4px makes "offerings" 5px wider
// than a phone draws it (54 against 48.7) and the smallest gap 2.8px instead of 5.3px.
// Measure the bar the way a phone draws it.
test.use({ launchOptions: { args: ['--font-render-hinting=none'] } });

for (const [path, label, width] of [['/signin', 'Sign in', 640], ['/signup', 'Create account', 320]] as const) {
  test(`Tab keeps ${label} above the bottom bar on short screens`, async ({ page }) => {
    await page.route('**/api/**', route => route.fulfill({ json: {} }));
    await page.setViewportSize({ width, height: 1000 });
    await page.goto(path);
    await tabAboveBar(page, page.getByRole('button', { name: 'Show password' }),
      page.getByRole('button', { name: label, exact: true }));
  });
}

for (const [path, first, next] of [
  ['/signin', 'signin-identifier', 'signin-password'],
  ['/signup', 'signup-name', 'signup-email'],
]) {
  test(`Shift+Tab keeps the first label visible on ${path}`, async ({ page }) => {
    await page.route('**/api/**', route => route.fulfill({ json: {} }));
    await page.setViewportSize({ width: 568, height: 320 });
    await page.goto(path);
    const field = page.locator('#' + first);
    const label = page.locator(`label[for="${first}"]`);
    await expect(field).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    for (const [width, height] of [[568, 320], [320, 400]]) {
      await page.setViewportSize({ width, height });
      await page.locator('#' + next).focus();
      // The previous input is still on screen but its label has just scrolled out.
      await field.evaluate(el => window.scrollBy({ top: el.getBoundingClientRect().top, behavior: 'instant' }));
      await page.keyboard.press('Shift+Tab');
      await expect(field).toBeFocused();
      await expect(label).toBeInViewport({ ratio: 0.99 });
      if (path === '/signin') {
        await page.keyboard.press('Shift+Tab');
        const google = page.getByTestId('google-door');
        await expect(google).toBeFocused();
        await expect(google).toBeInViewport({ ratio: 0.99 });
      }
    }
  });
}

test('the full width of every phone label belongs to its own button', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const bar = page.getByTestId('bottom-tab-bar');
  await expect(bar).toBeVisible();
  // A 34px home-indicator inset adds 17px on each side of the bar.
  await page.addStyleTag({ content: '@media (width: 393px) { :root { --bottom-nav-side: 17px; } }' });
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 339, 340, 360, 375, 390, 393, 430, 768]) {
    await page.setViewportSize({ width, height: 844 });
    await expect.poll(() => bar.evaluate(nav => {
      const touch = matchMedia('(pointer: coarse)').matches;
      return [...nav.querySelectorAll('button')].flatMap(button => {
        const rect = button.getBoundingClientRect();
        const label = button.getAttribute('aria-label');
        const ink = button.querySelector('.bottom-nav-label, svg')?.getBoundingClientRect() ?? rect;
        const y = rect.top + rect.height / 2;
        const failures = [ink.left + 1, ink.right - 1].filter(x => !button.contains(document.elementFromPoint(x, y)));
        if (touch && (rect.width < 44 || rect.height < 44)) return [label + ' too small'];
        return failures.length ? [label + ' intercepted'] : [];
      });
    }), { message: 'Button receiving the tap at ' + width + 'px' }).toEqual([]);
  }
});

test('bottom bar keeps the menu, the words, the logo and the account equidistant', async ({ page }, info) => {
  // One load, then each width by resizing: the bar is laid out by CSS, and six
  // cold loads of the site took close to the whole 30s under a parallel run.
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const bar = page.getByTestId('bottom-tab-bar');
  for (const width of [320, 390, 430, 600, 768, 1023]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(bar).toBeVisible();
    await expect.poll(() => page.evaluate(() => innerWidth)).toBe(width);
    const metrics = await bar.evaluate(nav => {
      const rect=(element:Element)=>{const r=element.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right};};
      const center=nav.querySelector('.bottom-nav-center')!;
      const labels=[...nav.querySelectorAll('.bottom-nav-label')];
      return {nav:rect(nav), center:rect(center), labels:labels.map(rect), spacers:[...nav.querySelectorAll('.bottom-nav-spacer')].map(el=>({width:el.getBoundingClientRect().width,display:getComputedStyle(el).display})),
        dividers:['::before','::after'].map(pseudo=>getComputedStyle(center,pseudo).content),
        ink:[nav.querySelector('.bottom-nav-menu svg')!,...labels.map(l=>{const r=document.createRange();r.selectNodeContents(l);return r;}),nav.querySelector('.bottom-nav-center svg')!,nav.querySelector('.bottom-nav-account svg')!]
          .map(el=>el.getBoundingClientRect()).map(r=>({x:r.x,right:r.right})).sort((a,b)=>a.x-b.x),
        overflow:document.documentElement.scrollWidth>innerWidth};
    });
    expect(metrics.overflow).toBe(false);
    expect(metrics.dividers.every(content=>content==='none'||content==='normal')).toBe(true);
    expect(Math.abs(metrics.center.x + metrics.center.width / 2 - width / 2)).toBeLessThan(1);
    for (let i=1;i<metrics.labels.length;i++) expect(metrics.labels[i].x).toBeGreaterThan(metrics.labels[i-1].right);
    // Adrian, 2026-11-27: "it should be equidistant". The gaps between what
    // the bar draws (menu, each word, the logo, the account) match, within a
    // couple of pixels for the halves holding words of different lengths.
    expect(metrics.spacers.length).toBe(metrics.labels.length + 2);
    expect(metrics.spacers.every(spacer=>spacer.width>0)).toBe(true);
    const gaps=metrics.ink.slice(1).map((r,i)=>r.x-metrics.ink[i].right);
    expect(Math.min(...gaps)).toBeGreaterThan(4);
    expect(Math.max(...gaps)-Math.min(...gaps)).toBeLessThan(4);
    await bar.screenshot({ path:info.outputPath(`bottom-bar-${width}.png`), animations:'disabled' });
    await test.info().attach(`spacing-${width}`, { body:JSON.stringify(metrics), contentType:'application/json' });
  }
});
