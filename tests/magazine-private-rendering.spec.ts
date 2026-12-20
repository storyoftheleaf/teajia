import { execFileSync, spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { expect, test } from './fixtures';

test.use({ launchOptions: { args: ['--mute-audio'] }, serviceWorkers: 'block', reducedMotion: 'reduce' });

const piece = 'ink-and-ash-fixture';
const draftPath = 'Workflow/3-Develop/DEV - Ink and Ash.md';
const continuation = ['The square bottle had a woven cap.', 'By morning we could see the pale ink.'];
const body = `We set a sheet of paper on the empty bench.

## The first sheet

%%side: bench.png · A fictional bench · flip%%

%%pull: m follow%%
> "The bottle was hidden in a drawer."

"${continuation[0]}"

%%/side%%

%%glyph: 紙%%

%%pull: l follow%%
> "The colour took a night to settle."

"${continuation[1]}"

%%/glyph%%

%%ending%%

%%saying%%
> "Close the jar first."

I folded the paper.`;

async function listen(process: ChildProcessWithoutNullStreams) {
  const lines = createInterface({ input: process.stdout });
  let stderr = '';
  process.stderr.setEncoding('utf8').on('data', part => { stderr += part; });
  for await (const line of lines) {
    if (/^http:\/\/127\.0\.0\.1:\d+$/.test(line)) return line;
  }
  throw new Error(`The local preview did not start. ${stderr}`);
}

test('approved continuation text renders and a resumed private preview obeys a saved hold', async ({ page }, info) => {
  const directory = await mkdtemp(path.join(await realpath(tmpdir()), 'teajia-preview-render-'));
  let viewer: ChildProcessWithoutNullStreams | undefined;
  try {
    const draft = path.join(directory, draftPath);
    const photos = path.join(directory, 'photos');
    const approval = path.join(directory, 'approval.json');
    await mkdir(path.dirname(draft), { recursive: true });
    await mkdir(photos);
    const dev = '---\nkind: DEV\n---\nSynthetic metadata.\n---\n' + body + '\n---\nSynthetic notes.\n';
    const hash = createHash('sha256').update(dev).digest('hex');
    const receipt = {
      path: draftPath, hash, hold: null, older: 0,
      approval: { schema: 'ar-create.magazine-send.v1', approvedBy: 'human:adrian', path: draftPath, piece, hash },
    };
    await Promise.all([
      writeFile(draft, dev),
      writeFile(path.join(directory, 'frame.json'), JSON.stringify({
        title: ['Ink', 'and Ash'], dek: 'A fictional visit.', author: 'Rin Example',
        subject: { name: 'Ari Sample', role: 'Maker' }, credit: ['Photograph by Miko Example.'],
      })),
      writeFile(approval, JSON.stringify(receipt)),
      writeFile(path.join(photos, 'bench.png'), Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64')),
    ]);
    execFileSync(process.execPath, [
      '--import', 'data:text/javascript,globalThis.fetch=()=>process.exit(99)',
      'scripts/mag-send.mjs', 'send', draft, piece, '--preview', directory, '--approval', approval,
    ], { timeout: 5_000 });
    const snapshotPath = path.join(directory, 'preview.json');
    const delivered = await readFile(snapshotPath);
    viewer = spawn(process.execPath, ['scripts/mag-preview.mjs', directory], { env: { ...process.env, PORT: '0' } });
    const origin = await listen(viewer);
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.goto(origin);
    await expect(page.getByRole('heading', { name: 'Ink and Ash' })).toBeVisible();
    const photo = page.getByRole('img', { name: 'A fictional bench' });
    await photo.scrollIntoViewIfNeeded();
    await photo.evaluate(img => (img as HTMLImageElement).decode());
    for (const [index, sentence] of continuation.entries()) {
      const words = page.getByText(sentence, { exact: false });
      await expect(words).toBeVisible();
      await words.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await expect(words).toBeInViewport();
      await page.screenshot({ path: info.outputPath(`continuation-${index + 1}.png`) });
    }
    await expect(page.getByText('Photograph by Miko Example.')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(await page.evaluate(() => window.innerWidth));

    const resumePreview = async () => {
      const checked = page.waitForResponse(response => response.url() === origin + '/edition.json', { timeout: 5000 });
      await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
      return (await checked).status();
    };
    const visiblePassage = page.getByText(continuation[1], { exact: false });
    await expect(visiblePassage).toBeInViewport();
    const before = await page.evaluate(() => window.scrollY);
    expect(await resumePreview()).toBe(200);
    await expect(visiblePassage).toBeInViewport();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(before);

    let firstStarted = false;
    let releaseFirst = () => {};
    const paused = new Promise<void>(resolve => { releaseFirst = resolve; });
    await page.route(origin + '/edition.json', async route => {
      if (!firstStarted) {
        const response = await route.fetch();
        expect(response.status()).toBe(200);
        firstStarted = true;
        await paused;
        return route.fulfill({ response });
      }
      return route.continue();
    });
    try {
      await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
      await expect.poll(() => firstStarted).toBe(true);
      await expect(visiblePassage).toBeHidden();
      expect.soft(await page.title()).toBe('Private Magazine Preview');
      await writeFile(approval, JSON.stringify({ ...receipt, hold: { summary: 'Synthetic consent hold.' } }));
      const rejected = page.waitForResponse(response => response.url() === origin + '/edition.json' && response.status() === 403);
      await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
      releaseFirst();
      expect((await rejected).status()).toBe(403);
    } finally {
      releaseFirst();
    }
    await expect(page.getByRole('alert')).toHaveText('Could not load the private edition.');
    await expect(page.getByRole('heading', { name: 'Ink and Ash' })).toHaveCount(0);
    await expect(page).not.toHaveTitle(/Ink and Ash/);
    await expect(visiblePassage).toHaveCount(0);
    await expect(photo).toHaveCount(0);
    expect(await readFile(snapshotPath)).toEqual(delivered);

    await writeFile(approval, JSON.stringify(receipt));
    expect(await resumePreview()).toBe(200);
    await expect(page.getByRole('heading', { name: 'Ink and Ash' })).toBeVisible();
    await photo.scrollIntoViewIfNeeded();
    await photo.evaluate(img => (img as HTMLImageElement).decode());
  } finally {
    if (viewer?.exitCode === null && viewer.signalCode === null) {
      const closed = new Promise<void>(resolve => viewer!.once('close', () => resolve()));
      viewer.kill();
      await closed;
    }
    await rm(directory, { recursive: true, force: true });
  }
});
