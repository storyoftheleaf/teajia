// Count the whole static dependency graph, including shared chunks. A new
// split or content hash must not make a route appear cheaper by itself.
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';

const dir = process.argv[2] || 'dist';
const manifest = JSON.parse(readFileSync(join(dir, '.vite/manifest.json'), 'utf8'));
const sizes = new Map();
function measure(start) {
  const seen = new Set();
  function visit(key) {
    if (seen.has(key)) return;
    seen.add(key);
    const { file, imports } = manifest[key];
    if (!sizes.has(file)) sizes.set(file, gzipSync(readFileSync(join(dir, file))).length);
    imports?.forEach(visit);
  }
  visit('index.html');
  visit(start);
  const bytes = [...seen].reduce((n, key) => n + sizes.get(manifest[key].file), 0);
  return { bytes, requests: seen.size };
}

// Maximum compressed JavaScript on a cold visit, in KiB. Check the actual
// production graph before any previous release's assets are considered.
for (const [page, pattern, limit] of [
  ['Shell', /^index\.html$/, 350],
  ['Read', /^src\/pages\/read\/ReadIndex\.tsx$/, 365],
  ['Shop', /(?:^_Shop-|^src\/components\/Shop\.tsx$)/, 450],
  // Wisdom pages and claims load after the page (src/wisdom/reference/wisdomData.ts): 704 -> 519 KiB, 2026-12-16;
  // composed entries joined them the same day: 532 -> 442 KiB.
  ['Product', /^src\/pages\/ProductPage\.tsx$/, 530],
  ['Manage', /(?:^_AdminApp-|^src\/admin\/AdminApp\.tsx$)/, 380],
]) {
  const key = Object.keys(manifest).find(k => pattern.test(k));
  if (!key) throw new Error(`Missing ${page} entry in the production manifest`);
  const { bytes, requests } = measure(key);
  // Only the Pages build has the live settings baked in, which adds a little. Kept free everywhere
  // else, so a page that just fits here cannot fail the live build after the merge (2026-12-31).
  const most = (process.env.CF_PAGES === '1' ? limit : limit - 1) * 1024;
  console.log(`${page}: ${Math.ceil(bytes / 1024)} / ${limit} KiB gzip in ${requests} JS files`);
  if (bytes > most) {
    console.error(`${page} exceeds its initial JS budget. Check new static imports and defer unused features.`);
    process.exitCode = 1;
  }
}
