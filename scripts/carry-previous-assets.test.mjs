import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  KEEP_MS, buildsToKeep, carryPreviousAssets, filesToCarry, historyFromManifest,
} from './carry-previous-assets.mjs';

// A page opened before a deploy must still load its sections after it
// (Adrian, iPhone app, tapping Read: "Importing a module script failed",
// 2026-12-06). The production build keeps the last few builds' files.

const NOW = Date.parse('2026-12-06T10:00:00Z');
const hoursAgo = h => new Date(NOW - h * 3600_000).toISOString();

function fakeDist(files) {
  const dist = mkdtempSync(join(tmpdir(), 'carry-'));
  mkdirSync(join(dist, 'assets'));
  writeFileSync(join(dist, 'version.json'), JSON.stringify({ buildId: 'new' }));
  for (const f of files) writeFileSync(join(dist, f), `// ${f}`);
  return dist;
}

function liveSite(routes) {
  const server = createServer((req, res) => {
    const path = req.url.split('?')[0].slice(1);
    const body = routes[path];
    if (body === undefined) {
      // Pages' habit: a missing file answered with the site's page.
      res.writeHead(200, { 'content-type': 'text/html' });
      return res.end('<!doctype html>');
    }
    res.writeHead(200, { 'content-type': path.endsWith('.json') ? 'application/json' : 'text/javascript' });
    res.end(typeof body === 'string' ? body : JSON.stringify(body));
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () =>
    resolve({ origin: `http://127.0.0.1:${server.address().port}`, close: () => server.close() })));
}

test('an open page keeps its section files across the next deploys', async () => {
  const dist = fakeDist(['assets/index-new.js', 'assets/ReadIndex-new.js']);
  const site = await liveSite({
    'asset-history.json': { builds: [
      { buildId: 'b2', at: hoursAgo(1), files: ['assets/index-b2.js', 'assets/ReadIndex-b2.js', 'assets/Gone-b2.js'] },
      { buildId: 'b1', at: hoursAgo(5), files: ['assets/index-b1.js', 'assets/ReadIndex-b2.js'] },
      { buildId: 'b0', at: new Date(NOW - KEEP_MS - 1).toISOString(), files: ['assets/index-b0.js'] },
    ] },
    'assets/index-b2.js': 'b2 entry',
    'assets/ReadIndex-b2.js': 'b2 read',
    'assets/index-b1.js': 'b1 entry',
    'assets/index-b0.js': 'b0 entry',
  });
  try {
    const { carried, history } = await carryPreviousAssets({ dist, origin: site.origin, now: NOW, log: () => {} });
    assert.deepEqual(carried.sort(), ['assets/ReadIndex-b2.js', 'assets/index-b1.js', 'assets/index-b2.js']);
    assert.equal(readFileSync(join(dist, 'assets/ReadIndex-b2.js'), 'utf8'), 'b2 read');
    // The site's page is never saved as a script.
    assert.equal(existsSync(join(dist, 'assets/Gone-b2.js')), false);
    // Older than the window: let go.
    assert.equal(existsSync(join(dist, 'assets/index-b0.js')), false);
    // The new build's own files are untouched and lead the history.
    assert.equal(readFileSync(join(dist, 'assets/ReadIndex-new.js'), 'utf8'), '// assets/ReadIndex-new.js');
    const written = JSON.parse(readFileSync(join(dist, 'asset-history.json'), 'utf8'));
    assert.deepEqual(written, history);
    assert.deepEqual(written.builds.map(b => b.buildId), ['new', 'b2', 'b1']);
    assert.deepEqual(written.builds[1].files, ['assets/index-b2.js', 'assets/ReadIndex-b2.js']);
  } finally {
    site.close();
  }
});

test('the first carrying build learns the live build from its Vite manifest', async () => {
  const dist = fakeDist(['assets/index-new.js']);
  const site = await liveSite({
    'version.json': { buildId: 'live' },
    '.vite/manifest.json': {
      'index.html': { file: 'assets/index-live.js', css: ['assets/index-live.css'] },
      '_ReadIndex.js': { file: 'assets/ReadIndex-live.js' },
      'font.woff2': { file: 'assets/font-live.woff2' },
    },
    'assets/index-live.js': 'live entry',
    'assets/index-live.css': 'live css',
    'assets/ReadIndex-live.js': 'live read',
  });
  try {
    const { carried } = await carryPreviousAssets({ dist, origin: site.origin, now: NOW, log: () => {} });
    assert.deepEqual(carried.sort(), ['assets/ReadIndex-live.js', 'assets/index-live.css', 'assets/index-live.js']);
  } finally {
    site.close();
  }
});

test('an unreachable live site leaves the new build exactly as Vite made it', async () => {
  const dist = fakeDist(['assets/index-new.js']);
  const { carried, history } = await carryPreviousAssets({ dist, origin: 'http://127.0.0.1:1', now: NOW, log: () => {} });
  assert.deepEqual(carried, []);
  assert.deepEqual(history.builds.map(b => b.buildId), ['new']);
});

test('pure rules: window, order and only scripts and styles', () => {
  const kept = buildsToKeep({ builds: [
    { buildId: 'a', at: hoursAgo(1), files: ['assets/x-a.js'] },
    { buildId: 'old', at: hoursAgo(24 * 4), files: ['assets/x-old.js'] },
    { nonsense: true },
  ] }, NOW);
  assert.deepEqual(kept.map(b => b.buildId), ['a']);
  assert.deepEqual(filesToCarry([{ files: ['assets/x-a.js', 'assets/x-a.js', 'assets/pic-a.png', '../etc/passwd'] }], []), ['assets/x-a.js']);
  assert.deepEqual(historyFromManifest({ e: { file: 'assets/e.js', css: ['assets/e.css'] } }, 'id', 't').builds[0].files, ['assets/e.css', 'assets/e.js']);
});

test('the production build runs the carry step after Vite', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.match(pkg.scripts.build, /vite build && node scripts\/carry-previous-assets\.mjs dist/);
});
