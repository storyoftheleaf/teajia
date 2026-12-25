import { expect, test, type Page } from './fixtures';

const products = [
  { id: 'bare-tea', type: 'Green', images: [] },
  { id: 'bare-pot', type: 'Teaware', images: [] },
  { id: 'single-photo-tea', type: 'Green', images: ['/leaf.jpg'] },
  { id: 'single-photo-pot', type: 'Teaware', images: ['/pot.jpg'] },
  { id: 'photographed-tea', type: 'Green', images: ['/leaf.jpg', '/cake.jpg', '/leaves.jpg'] },
  { id: 'pot', type: 'Teaware', images: ['/pot.jpg', '/base.jpg', '/side.jpg', '/lid.jpg'] },
].map(({ id, type, images }) => ({
  id, type, slug: id, product_name: id, status: 'Active', stock_grams: 100, quantity_units: 1,
  image_url: images[0], additional_images: images.slice(1), tasting_notes: [],
}));

async function mockCatalog(page: Page, catalog = products) {
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    const match = catalog.find(product => path.endsWith('/products/' + product.id));
    const json = path.endsWith('/products/public') || path.endsWith('/products') ? catalog : match ?? [];
    return route.fulfill({ json });
  });
}

test('a full photo row keeps a readable action with visible keyboard focus', async ({ page, browserName }) => {
  const tea = products.find(p => p.id === 'photographed-tea')!;
  await mockCatalog(page, [{ ...tea, additional_images: ['/2.jpg', '/3.jpg', '/4.jpg', '/5.jpg'] }]);
  await page.addInitScript(() => localStorage.setItem('teajia_theme', 'light'));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 320, height: 650 });
  const href = '/shop/product/photographed-tea?store=the-test-shop#gallery';
  await page.goto(href, { waitUntil: 'domcontentloaded' });
  const add = page.getByRole('button', { name: 'Add your photo', exact: true });
  await expect(add).toBeVisible({ timeout: 15_000 });
  const contrast = () => add.evaluate(button => {
    button.getAnimations().forEach(animation => animation.finish());
    const luminance = (color: string) => {
      const [r, g, b] = color.match(/\d+/g)!.slice(0, 3).map(channel => {
        const c = Number(channel) / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const paper = luminance(getComputedStyle(document.body).backgroundColor);
    const ink = luminance(getComputedStyle(button.querySelector('.product-photo-add__words')!).color);
    return (paper + 0.05) / (ink + 0.05);
  });
  await expect.poll(contrast).toBeGreaterThanOrEqual(4.5);
  await expect(add).toHaveText('+ Add your photo', { useInnerText: true });
  await page.evaluate(() => document.fonts.ready);
  await page.getByRole('button', { name: 'Show photo 5 of 5' }).focus();
  // Option-Tab includes buttons in WebKit's keyboard navigation.
  await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
  await expect(add).toBeFocused();
  await expect(add).not.toHaveCSS('box-shadow', 'none');
  // Measure before hover. Playwright would otherwise scroll the focused
  // button out from behind the order bar and hide a real keyboard failure.
  await expect.poll(() => add.evaluate(button => {
    const box = button.getBoundingClientRect();
    const fade = document.querySelector('.edge-fade')!.getBoundingClientRect();
    return box.top >= 0 && box.bottom <= fade.top + 1
      && button.contains(document.elementFromPoint(box.left + 3, box.bottom - 3));
  })).toBe(true);
  await add.hover();
  expect(await contrast()).toBeGreaterThanOrEqual(4.5);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(url => url.pathname === '/signin' && url.searchParams.get('returnTo') === href);
});

for (const width of [320, 390, 1280]) {
  test(`photo placement and sign-in return at ${width}px`, async ({ page }) => {
    // Six product pages opened cold, one after another, on a shared CI runner.
    test.slow();
    await mockCatalog(page);
    await page.setViewportSize({ width, height: 850 });
    for (const product of products) {
      const href = `/shop/product/${product.slug}?store=the-test-shop#gallery`;
      await page.goto(href, { waitUntil: 'domcontentloaded' });
      const add = page.getByRole('button', { name: /^Add (picture|your photo)$/ });
      // The product page loads behind a short Loading screen; give it the time a cold page takes.
      await expect(add).toHaveCount(1, { timeout: 15_000 });
      await expect(add).toBeVisible();
      if (product.image_url) {
        await expect(add).toHaveAccessibleName('Add your photo');
        await page.evaluate(async () => { await document.fonts.ready; });
        const placement = await add.evaluate(button => ({
          strip: button.closest('.tea-product-strip__photos') ? 'folio' : button.closest('.alcove-gallery') ? 'gallery' : null,
          last: button.parentElement?.lastElementChild === button,
          thumbnails: button.parentElement?.querySelectorAll('img').length ?? 0,
          // Measure the full hit box, including the folio’s one-sided divider.
          width: (button as HTMLElement).offsetWidth,
          height: (button as HTMLElement).offsetHeight,
        }));
        // A multi-photo tea keeps its lead thumbnail so readers can switch back.
        // A single tea photo needs no selector. Teaware always shows the strip.
        expect(placement.strip).toBe(width === 1280 && product.type !== 'Teaware' ? 'folio' : 'gallery');
        expect(placement.last).toBe(true);
        expect(placement.thumbnails).toBe(product.type === 'Teaware' || product.additional_images.length > 0
          ? product.additional_images.length + 1 : 0);
        // In the folio band the plus is a slim tile as tall as the photos; elsewhere it is a square.
        if (placement.strip === 'folio') expect(placement.height).toBeGreaterThanOrEqual(placement.width);
        else expect(placement.width).toBe(placement.height);
        expect(placement.width).toBeGreaterThanOrEqual(44);
        if (placement.strip !== 'folio') {
          // A square can fit in its row while the words spill across its edges.
          const caption = await add.evaluate(button => {
            const box = button.getBoundingClientRect();
            const tile = button.querySelector('.product-photo-add__tile') as HTMLElement;
            const range = document.createRange();
            range.selectNodeContents(tile);
            const label = range.getBoundingClientRect();
            return {
              words: tile.innerText.trim(),
              inset: Math.min(label.left - box.left, box.right - label.right, label.top - box.top, box.bottom - label.bottom),
            };
          });
          expect(caption.words).toMatch(/^(Your photo|Photo)$/);
          expect(caption.inset, product.id).toBeGreaterThanOrEqual(2);
        }
        if (width === 320 && product.id === 'pot') {
          await add.locator('.product-photo-add__tile').evaluate(tile => {
            (tile as HTMLElement).style.fontSize = `${2 * parseFloat(getComputedStyle(tile).fontSize)}px`;
          });
          await expect(add.locator('.product-photo-add__camera')).toBeVisible();
          await expect(add.locator('.product-photo-add__short')).toBeHidden();
          await expect(add).toHaveAccessibleName('Add your photo');
        }
        if (product.id === 'single-photo-tea' && width === 320) {
          // WebKit could keep the previous grid row height and route a tap on
          // the bottom edge of Add your photo to Taste after widening a phone.
          for (const size of [{ width: 568, height: 320 }, { width: 767, height: 920 }, { width, height: 850 }]) {
            await page.setViewportSize(size);
            await add.evaluate(button => button.scrollIntoView({ block: 'center', behavior: 'instant' }));
            await expect.poll(() => add.evaluate(button => {
              const box = button.getBoundingClientRect();
              return box.bottom <= button.parentElement!.getBoundingClientRect().bottom + 1
                && button.contains(document.elementFromPoint(box.left + 3, box.bottom - 3));
            })).toBe(true);
          }
        }
        if (product.id === 'photographed-tea') {
          const lead = page.getByRole('group', { name: 'Product gallery' }).locator('img.alcove-thumb-img').first();
          const strip = page.getByRole('group', { name: 'Photo thumbnails' });
          for (const [number, src] of [[2, '/cake.jpg'], [1, '/leaf.jpg']] as const) {
            const thumb = strip.getByRole('button', { name: `Show photo ${number} of 3` });
            await thumb.click();
            await expect(thumb).toHaveAttribute('aria-pressed', 'true');
            await expect(lead).toHaveAttribute('src', src);
          }
        }
      } else {
        await expect(page.locator('.alcove-gallery')).toHaveCount(0);
        await expect(add).toHaveText('+ Add picture');
        // With no photos at all, the add button stands where the photos would be,
        // above the facts box (Adrian, 2026-11-24).
        const inPhotoPlace = await add.evaluate(button => {
          const facts = document.querySelector('[data-testid="tea-facts"]');
          return Boolean(button.closest('.tea-product-photo-empty'))
            && (!facts || Boolean(button.compareDocumentPosition(facts) & Node.DOCUMENT_POSITION_FOLLOWING));
        });
        expect(inPhotoPlace).toBe(true);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      }
      await add.click();
      await expect(page).toHaveURL(url => url.pathname === '/signin' && url.searchParams.get('returnTo') === href);
    }
  });
}

test('members can start a private photo upload from tea and teaware listings', async ({ page }) => {
  const claims = { sub: 'member-1', email: 'reader@example.test', role: 'user', exp: Math.floor(Date.now() / 1000) + 3600 };
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const token = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(claims)}.sig`;
  await page.addInitScript(jwt => localStorage.setItem('teajia_token', jwt), token);
  await mockCatalog(page);
  await page.route('**/api/auth/me', route => route.fulfill({ json: { ...claims, id: claims.sub, name: 'Reader' } }));
  await page.route('**/api/family/photographs', route => route.fulfill({ status: 201, json: {} }));

  for (const product of products.filter(p => !p.id.startsWith('single-photo'))) {
    // Signed in once the member is known; a signed-out tap would go to /signup and the chooser below would never open.
    const known = page.waitForResponse(response => new URL(response.url()).pathname === '/api/auth/me');
    await page.goto(`/shop/product/${product.id}?store=the-test-shop`);
    await known;
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: /^Add (picture|your photo)$/ }).click();
    const upload = page.waitForRequest(request => request.method() === 'POST' && new URL(request.url()).pathname === '/api/family/photographs');
    const png = await page.evaluate(() => document.createElement('canvas').toDataURL().split(',')[1]);
    await (await chooser).setFiles({ name: 'sample.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
    const request = await upload;
    expect(request.headers().authorization).toBe(`Bearer ${token}`);
    const form = await new Response(request.postDataBuffer(), { headers: { 'content-type': request.headers()['content-type'] } }).formData();
    expect(form.get('product_id')).toBe(product.id);
    expect(Array.from(form.keys()).sort()).toEqual(['full', 'product_id', 'small']);
  }
});
