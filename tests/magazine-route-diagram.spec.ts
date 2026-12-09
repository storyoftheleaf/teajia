import { expect, test } from './fixtures';

test.use({ launchOptions: { args: ['--mute-audio'] }, serviceWorkers: 'block', reducedMotion: 'reduce' });
const slug = 'fictional-workshop-route-diagram';
const title = 'A route across the fictional workshop';
const stops = Array.from({ length: 14 }, (_, index) =>
  `Fictional route stop ${index + 1} through the labelled paper arch beside the north notebook desk`);
const compactStops = ['Door', 'Bench', 'Window'];

for (const block of ['map', 'timeline'] as const) {
  test(`the immersive ${block} keeps long names legible in route order`, async ({ page, baseURL }, info) => {
    if (info.project.use.hasTouch) await page.setViewportSize({ width: 320, height: 730 });
    const origin = new URL(baseURL!).origin;
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.route('**/api/**', route => route.fulfill({ json: new URL(route.request().url()).pathname === '/api/articles/' + slug ? {
      id: slug, slug, title, status: 'published', layout_template: 'immersive_scroll', tags: [],
      blocks: [
        { type: 'map', locations: compactStops },
        block === 'map' ? { type: 'map', locations: stops } : { type: 'list', variant: 'timeline', items: stops },
      ],
    } : [] }));
    await page.goto('/article/' + slug);
    await expect(page).toHaveTitle(title + ' · Teajia', { timeout: 15000 });
    const diagrams = page.getByRole('img', { name: 'Origin route' });
    expect(await diagrams.first().locator('text').allTextContents()).toEqual(compactStops);

    const labelledRoute = page.getByRole('list', { name: 'Route stops' }).filter({ hasText: stops[0] });
    await expect(labelledRoute.getByRole('listitem')).toHaveCount(stops.length);
    const stopTexts = labelledRoute.getByRole('listitem').locator('span');
    expect(await stopTexts.allTextContents()).toEqual(stops);
    const last = labelledRoute.getByText(stops.at(-1)!, { exact: true });
    await last.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await expect(last).toBeInViewport({ ratio: 0.9 });
    expect(await last.evaluate(node => {
      const words = document.createRange();
      words.selectNodeContents(node);
      return Array.from(words.getClientRects()).every(rect => rect.left >= 0 && rect.right <= innerWidth + 1);
    })).toBe(true);
    await page.screenshot({ path: info.outputPath('named-route-stops.png') });
  });
}
