/**
 * Draws the link-preview card for every tea in the shop: the picture a chat
 * app shows under a pasted teajia.com/shop/product/... link (Adrian,
 * 2026-12-23: Share sends the link alone, and its preview is the card).
 *
 *   node scripts/tea-share-cards.mjs            draw the missing cards into .tea-cards/
 *   node scripts/tea-share-cards.mjs --upload   and put them in the media bucket
 *
 * It is the same drawing the Share sheet shows (renderShareCard with the
 * tea's plate), wide, 1200x630. A card's file name carries a fingerprint of
 * what is on it (functions/teaShareCard.ts), so only teas that are new or
 * have changed are drawn. The workflow "Tea share cards" runs it on a timer.
 *
 * Starts its own Vite server pointed at the live site (read only: it reads
 * the public tea list and the photos) and its own headless browser.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createServer } from 'vite';
import { chromium } from 'playwright';

const SITE = process.env.TEAJIA_SITE ?? 'https://www.teajia.com';
const upload = process.argv.includes('--upload');
const outDir = '.tea-cards';
process.env.TEAJIA_API_PROXY ??= SITE;

const server = await createServer({ server: { port: 0, strictPort: false }, logLevel: 'silent' });
await server.listen();
const base = server.resolvedUrls.local[0].replace(/\/$/, '');
const { teaCardInputs, teaCardKey } = await server.ssrLoadModule('/functions/teaShareCard.ts');

const res = await fetch(`${SITE}/api/products/public`);
if (!res.ok) throw new Error(`the tea list answered ${res.status}`);
const teas = await res.json();

const todo = [];
let failed = 0;
for (const tea of teas) {
  const inputs = teaCardInputs(tea);
  if (!tea.id || !inputs) continue;
  const key = teaCardKey(tea.id, inputs);
  const have = await fetch(`${SITE}/api/media/${key}`, { method: 'HEAD' });
  if (!have.ok) todo.push({ key, inputs, name: inputs.title });
}
console.log(`${teas.length} teas, ${todo.length} cards to draw`);

const browser = todo.length ? await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}) : null;
try {
  if (browser) {
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 }, colorScheme: 'dark' });
    await page.goto(base + '/shop', { waitUntil: 'load' });
    await page.waitForTimeout(1500);
    fs.mkdirSync(outDir, { recursive: true });
    for (const { key, inputs, name } of todo) {
      try {
        const b64 = await page.evaluate(async (card) => {
          await document.fonts.ready;
          // The drawing goes on without a photo that will not load, and a card
          // is kept for good under its name: load the photo first or draw nothing.
          if (card.image) {
            const { mediaUrl } = await import('/src/lib/mediaUrl.ts');
            const photo = new Image();
            photo.crossOrigin = 'anonymous';
            photo.src = mediaUrl(card.image);
            await photo.decode().catch(() => { throw new Error(`the photo did not load: ${card.image}`); });
          }
          const { renderShareCard } = await import('/src/components/article/SharePanel.tsx');
          const { mediaUrl } = await import('/src/lib/mediaUrl.ts');
          const blob = await renderShareCard({ id: 'card', slug: 'card', kicker: 'Teajia · Shop', ...card, image: card.image ? mediaUrl(card.image) : undefined }, 'landscape');
          if (!blob) throw new Error('the card did not draw');
          const bytes = new Uint8Array(await blob.arrayBuffer());
          let s = '';
          for (const b of bytes) s += String.fromCharCode(b);
          return btoa(s);
        }, inputs);
        const file = path.join(outDir, key);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, Buffer.from(b64, 'base64'));
        if (upload) {
          execFileSync('npx', ['wrangler', 'r2', 'object', 'put', `teajia-media/${key}`, '--file', path.resolve(file),
            '--content-type', 'image/jpeg', '--remote'], { cwd: 'worker', stdio: 'inherit' });
        }
        console.log(`drew ${name}: ${key}`);
      } catch (e) {
        failed += 1;
        // One tea's photo that will not load leaves that tea on its photo; the rest go on.
        console.error(`could not draw ${name}: ${e instanceof Error ? e.message : e}`);
      }
    }
  }
} finally {
  await browser?.close();
  await server.close();
}
// A run that could not draw something shows red, so it is seen.
if (failed) {
  console.error(`${failed} of ${todo.length} cards were not drawn`);
  process.exitCode = 1;
}
