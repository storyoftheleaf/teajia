#!/usr/bin/env node
// Waits for teajia.com to serve main's newest commit (.github/workflows/live-catch-up.yml).
// Prints behind=true|false and ref=<sha> to GITHUB_OUTPUT. Never deploys itself.
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** The build number vite.config.ts stamps for a commit (version.json buildId). */
export function buildIdFor(sha) {
  return BigInt(`0x${sha.slice(0, 12)}`).toString(36);
}

function mainHead() {
  const line = execFileSync('git', ['ls-remote', 'origin', 'refs/heads/main'], { encoding: 'utf8' });
  return line.split(/\s/)[0];
}

async function liveBuild(site) {
  try {
    const res = await fetch(`${site}/version.json?catchup=${Date.now()}`, { cache: 'no-store' });
    return res.ok ? (await res.json()).buildId : undefined;
  } catch {
    return undefined;
  }
}

/** Polls until the site serves main's head, or the time runs out. */
export async function watch({ site, waitMs, everyMs = 30_000, head = mainHead, live = liveBuild, sleep = ms => new Promise(r => setTimeout(r, ms)), now = Date.now }) {
  const until = now() + waitMs;
  let sha = head();
  for (;;) {
    sha = head();
    const served = await live(site);
    if (served === buildIdFor(sha)) return { behind: false, ref: sha, served };
    if (now() >= until) return { behind: true, ref: sha, served };
    await sleep(everyMs);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const i = process.argv.indexOf('--wait-minutes');
  const minutes = i > 0 ? Number(process.argv[i + 1]) : 15;
  const site = process.env.SITE || 'https://www.teajia.com';
  const result = await watch({ site, waitMs: minutes * 60_000 });
  console.log(result.behind
    ? `teajia.com still serves ${result.served ?? 'nothing readable'} after ${minutes} minutes; publishing ${result.ref}`
    : `teajia.com serves main ${result.ref.slice(0, 7)}`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `behind=${result.behind}\nref=${result.ref}\n`);
}
