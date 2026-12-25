/**
 * What every playbook walk shares: a phone in the practice shop, a screen
 * saved at each step, and the numbered marks measured from the page itself.
 * Never points at the live shop: the site and its API must both be local.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = resolve(fileURLToPath(new URL('../..', import.meta.url)));
export const SITE = process.env.REVIEW_SITE ?? 'http://localhost:7930';
export const API = process.env.REVIEW_API ?? 'http://127.0.0.1:8930';
const isLocal = address => ['localhost', '127.0.0.1'].includes(new URL(address).hostname);
if (![SITE, API].every(isLocal)) throw new Error('A playbook walk runs in the practice shop only.');
const slot = (Number(new URL(API).port) - 8900) / 10;
const dbDir = join(root, `worker/.wrangler/review/slot-${slot}/v3/d1/miniflare-D1DatabaseObject`);

/** Runs SQL in the practice shop's own database file. */
export function sql(text) {
  const file = readdirSync(dbDir).find(name => name.endsWith('.sqlite') && name !== 'metadata.sqlite');
  return execFileSync('sqlite3', ['-cmd', '.timeout 5000', join(dbDir, file)], { input: text, encoding: 'utf8' }).trim();
}
export const q = value => (value === null || value === undefined ? 'NULL' : typeof value === 'number' ? String(value) : `'${String(value).replaceAll("'", "''")}'`);

export async function startWalk(journey) {
  const out = process.env.PLAYBOOK_OUT ?? join(root, 'test-results/playbook', journey);
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch(process.env.REVIEW_CHROMIUM ? { executablePath: process.env.REVIEW_CHROMIUM } : {});
  const steps = {};

  /** A person with their own phone: nothing they do is remembered by anyone else's. */
  async function person(session) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark', reducedMotion: 'reduce', serviceWorkers: 'block' });
    // A local site can still be built to call the live API (`npm run dev` is), so the
    // page is held too: away from this machine it may only fetch pictures and fonts.
    await context.route(url => !isLocal(url), route => {
      const { pathname } = new URL(route.request().url());
      const read = ['GET', 'HEAD'].includes(route.request().method());
      return read && (!pathname.startsWith('/api/') || pathname.startsWith('/api/media/')) ? route.continue() : route.abort();
    });
    if (session) {
      await context.addInitScript(({ token, account }) => {
        localStorage.setItem('teajia_token', token);
        localStorage.setItem('teajia_active_account', account);
      }, session);
    }
    const page = await context.newPage();
    page.setDefaultTimeout(12_000);
    page.on('pageerror', error => { (steps.errors ??= []).push(error.message); });
    return page;
  }

  /** Saves the screen as it stands, with a box for each thing to press or read. */
  async function shoot(page, id, targets = {}, { scrollTo, hold } = {}) {
    if (scrollTo) {
      // Placed under the site's own top bar, where a thumb would leave it.
      await scrollTo.first().evaluate(el => { window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 120); });
    }
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() => [...document.images].every(image => image.complete || image.getBoundingClientRect().top > innerHeight), null, { timeout: 15_000 }).catch(() => {});
    await page.waitForTimeout(hold ?? 900);
    const { width, height } = page.viewportSize();
    const marks = [];
    for (const [name, target] of Object.entries(targets)) {
      const box = await target.first().boundingBox();
      if (!box) throw new Error(`${id}: "${name}" is not on the screen`);
      if (box.y + box.height < 0 || box.y > height) throw new Error(`${id}: "${name}" is off the screen (y ${Math.round(box.y)})`);
      const pct = (value, whole) => Math.round((value / whole) * 10_000) / 100;
      marks.push({ name, x: pct(box.x, width), y: pct(box.y, height), w: pct(box.width, width), h: pct(box.height, height) });
    }
    await page.screenshot({ path: join(out, `${id}.jpg`), type: 'jpeg', quality: 82 });
    steps[id] = { path: new URL(page.url()).pathname, marks };
    console.log(`saved ${id} (${marks.length} marks)`);
  }

  async function finish() {
    writeFileSync(join(out, 'marks.json'), `${JSON.stringify({ walked: new Date().toISOString(), steps }, null, 2)}\n`);
    await browser.close();
    console.log(`Screens and marks are in ${out}`);
    if (steps.errors) { console.error('Page errors on the way:', steps.errors); process.exitCode = 1; }
  }
  return { person, shoot, finish };
}

export async function signInAs(name, password = name) {
  const answer = await fetch(`${API}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identifier: name, password }) });
  if (!answer.ok) throw new Error(`Sign in as ${name}: ${answer.status}`);
  const body = await answer.json();
  return { token: body.token, account: body.active_account_id ?? '' };
}
