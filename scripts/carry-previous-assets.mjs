#!/usr/bin/env node
// Keep the last few builds' scripts and styles on the live site.
//
// Every lazy section (Read, Tea table, Shop, Manage rooms) is its own hashed
// file under /assets/. A Cloudflare Pages deploy serves only the files of the
// build it carries, so a page opened before a deploy asked for a file that no
// longer existed and the browser said "Importing a module script failed"
// (Adrian, iPhone app, tapping Read, 2026-12-06). Auto-merge ships several
// builds a morning, so an open phone is usually a build or two behind.
//
// After `vite build` on Cloudflare's production build, this copies the files of
// the builds still live in the last KEEP_MS back into dist/assets, downloaded
// from the live site itself, and writes dist/asset-history.json so the next
// build knows what to keep. Hashed names never collide, so the new build's own
// files are untouched. Any failure leaves the new build exactly as Vite made
// it; the reload into the newer build (src/lib/versionCheck.ts) still covers
// a page older than the window.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const KEEP_MS = 3 * 24 * 60 * 60 * 1000;
export const MAX_BUILDS = 40;
// Every carried file is one request to the live site, and a request that misses
// Cloudflare's cache runs the /assets/ Pages Function and counts against the
// account's Workers allowance. At 12,000 a build, with a build stamp that
// renamed nearly every chunk on every build, 31 deploys on 2026-12-15 asked
// for about 189,000 files and took the site past the free 100,000 a day
// (error 1027). Newest builds come first, so the cap drops only the oldest.
export const MAX_CARRIED_FILES = 2_000;
const FETCH_MS = 20_000; // a stalled live site must never stall the production build
const CARRIED = /^assets\/[A-Za-z0-9_.-]+\.(?:js|mjs|css)$/;

/** The files of the build in `dist` that an older page could ask for. */
export function currentFiles(dist) {
  return readdirSync(join(dist, 'assets'))
    .map(name => `assets/${name}`)
    .filter(path => CARRIED.test(path))
    .sort();
}

/** The builds a page could still be open on, newest first, from the live history. */
export function buildsToKeep(history, now) {
  const builds = Array.isArray(history?.builds) ? history.builds : [];
  return builds
    .filter(b => b && typeof b.buildId === 'string' && Array.isArray(b.files) && now - Date.parse(b.at) < KEEP_MS)
    .slice(0, MAX_BUILDS);
}

/** Which files to bring back: every kept build's file the new build lacks, newest builds first. */
export function filesToCarry(kept, current) {
  const have = new Set(current);
  const carry = [];
  for (const build of kept) {
    for (const path of build.files) {
      if (!CARRIED.test(path) || have.has(path)) continue;
      have.add(path);
      carry.push(path);
    }
  }
  return carry.slice(0, MAX_CARRIED_FILES);
}

/** Before any history exists: the live build's own list from Vite's manifest. */
export function historyFromManifest(manifest, buildId, at) {
  const files = new Set();
  for (const entry of Object.values(manifest ?? {})) {
    if (entry?.file) files.add(entry.file);
    for (const css of entry?.css ?? []) files.add(css);
  }
  return { builds: [{ buildId, at, files: [...files].filter(p => CARRIED.test(p)).sort() }] };
}

async function getJson(origin, path) {
  const res = await fetch(`${origin}/${path}?ts=${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(FETCH_MS) });
  if (!res.ok) return null;
  return res.json();
}

async function liveHistory(origin, now) {
  const history = await getJson(origin, 'asset-history.json').catch(() => null);
  if (history?.builds) return history;
  const [manifest, version] = await Promise.all([
    getJson(origin, '.vite/manifest.json').catch(() => null),
    getJson(origin, 'version.json').catch(() => null),
  ]);
  if (!manifest || !version?.buildId) return { builds: [] };
  return historyFromManifest(manifest, version.buildId, new Date(now).toISOString());
}

async function download(origin, path, dist) {
  const res = await fetch(`${origin}/${path}`, { signal: AbortSignal.timeout(FETCH_MS) });
  const type = res.headers.get('content-type') || '';
  // A missing file answered with the site's page is not a script.
  if (!res.ok || type.includes('text/html')) return false;
  const bytes = Buffer.from(await res.arrayBuffer());
  if (bytes.length === 0) return false;
  const out = join(dist, path);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, bytes);
  return true;
}

export async function carryPreviousAssets({ dist, origin, now = Date.now(), log = console.log }) {
  const buildId = JSON.parse(readFileSync(join(dist, 'version.json'), 'utf8')).buildId;
  const current = currentFiles(dist);
  const at = new Date(now).toISOString();
  let kept = [];
  let carried = [];
  try {
    const history = await liveHistory(origin, now);
    kept = buildsToKeep(history, now).filter(b => b.buildId !== buildId);
    const wanted = filesToCarry(kept, current);
    const ok = new Set();
    for (let i = 0; i < wanted.length; i += 16) {
      const batch = wanted.slice(i, i + 16);
      const results = await Promise.all(batch.map(p => download(origin, p, dist).catch(() => false)));
      batch.forEach((p, j) => { if (results[j]) ok.add(p); });
    }
    carried = wanted.filter(p => ok.has(p));
    // A kept build lists only the files it really has now.
    kept = kept.map(b => ({ ...b, files: b.files.filter(p => ok.has(p) || current.includes(p)) }));
    log(`carry-previous-assets: kept ${carried.length} of ${wanted.length} files from ${kept.length} earlier builds`);
  } catch (err) {
    log(`carry-previous-assets: skipped (${err instanceof Error ? err.message : err}); this build ships alone`);
    kept = [];
  }
  const history = { builds: [{ buildId, at, files: current }, ...kept] };
  writeFileSync(join(dist, 'asset-history.json'), JSON.stringify(history) + '\n');
  return { carried, history };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // Only Cloudflare's own production build carries files forward; local, CI and
  // preview builds stay exactly what Vite made. GitHub's exact-artifact build
  // (deploy-worker.yml) sets CF_PAGES too, and its file list must be this
  // build's alone, so it is left out.
  const production = process.env.CF_PAGES === '1' && process.env.CF_PAGES_BRANCH === 'main' && process.env.GITHUB_ACTIONS !== 'true';
  const dist = process.argv[2] || 'dist';
  if (!production) {
    console.log('carry-previous-assets: not the production Pages build, nothing carried');
  } else if (!existsSync(join(dist, 'version.json'))) {
    console.log('carry-previous-assets: no version.json in the build, nothing carried');
  } else {
    // Nothing here may fail the production build.
    await carryPreviousAssets({ dist, origin: process.env.PREVIOUS_ASSETS_ORIGIN || 'https://www.teajia.com' })
      .catch(err => console.log(`carry-previous-assets: skipped (${err instanceof Error ? err.message : err})`));
  }
}
